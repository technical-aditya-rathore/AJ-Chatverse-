import { Router } from "express";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { retrieveRelevantChunks } from "../lib/rag.js";
import { toolDefinitions, serverTools, executeTool } from "../lib/tools.js";

export const chatRouter = Router();
chatRouter.use(requireAuth);

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const chatSchema = z.object({
  conversationId: z.string(),
  message: z.string().min(1),
  attachments: z
    .array(z.object({ name: z.string(), mediaType: z.string(), data: z.string() }))
    .optional(),
});

function deriveTitle(text: string) {
  const trimmed = text.trim().replace(/\s+/g, " ");
  return trimmed.length > 60 ? trimmed.slice(0, 57) + "..." : trimmed || "New chat";
}

const MAX_TOOL_ROUNDS = 5;

chatRouter.post("/", async (req: AuthedRequest, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const provider = process.env.AI_PROVIDER ?? "anthropic";
  if (provider === "gemini" && !process.env.GEMINI_API_KEY?.trim()) {
    return res.status(503).json({ error: "Gemini API key is missing. Add GEMINI_API_KEY to backend/.env and restart the backend." });
  }
  if (provider === "anthropic" && (!process.env.ANTHROPIC_API_KEY?.trim() || process.env.ANTHROPIC_API_KEY === "sk-ant-your-key-here")) {
    return res.status(503).json({ error: "Anthropic API key is missing. Add a valid key to backend/.env and restart the backend." });
  }
  const { conversationId, message, attachments } = parsed.data;
  const userId = req.userId as string;

  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, userId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!conversation) return res.status(404).json({ error: "Conversation not found" });

  await prisma.message.create({
    data: {
      conversationId,
      role: "user",
      content: message,
      attachments: attachments ? JSON.stringify(attachments.map((a) => ({ name: a.name, type: a.mediaType }))) : null,
    },
  });

  if (conversation.messages.length === 0) {
    await prisma.conversation.update({ where: { id: conversationId }, data: { title: deriveTitle(message) } });
  }

  // Retrieve relevant document context for this query (RAG), if the user has any ready documents.
  const relevantChunks = await retrieveRelevantChunks(userId, message);
  const systemPrompt = buildSystemPrompt(relevantChunks);

  const history: Anthropic.MessageParam[] = conversation.messages.map((m: { role: string; content: string }) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: m.content,
  }));

  const userContent: Anthropic.MessageParam["content"] = [{ type: "text", text: message }];
  if (attachments?.length) {
    for (const a of attachments) {
      if (a.mediaType.startsWith("image/")) {
        userContent.unshift({ type: "image", source: { type: "base64", media_type: a.mediaType as any, data: a.data } });
      }
    }
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  if (process.env.DEMO_MODE === "true") {
    const demoText = `Demo mode is active. I received: "${message}"\n\nAdd Anthropic credits, or connect a local/provider API later to receive live AI answers.`;
    await prisma.message.create({ data: { conversationId, role: "assistant", content: demoText } });
    await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    res.write(`data: ${JSON.stringify({ type: "chunk", text: demoText })}\n\n`);
    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    return res.end();
  }

  if (provider === "gemini") {
    const contents = [
      ...history.map((item) => ({ role: item.role === "assistant" ? "model" : "user", parts: [{ text: item.content as string }] })),
      { role: "user", parts: [{ text: message }] },
    ];
    const configuredModel = process.env.GEMINI_MODEL ?? "gemini-flash-latest";
    const models = [...new Set([configuredModel, "gemini-3.6-flash", "gemini-3.5-flash", "gemini-flash-lite-latest"])]
      .map((model) => model.replace(/^models\//, ""));
    let geminiResponse: Response | null = null;
    let lastDetail = "";

    for (const model of models) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(process.env.GEMINI_API_KEY!.trim())}`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt }] }, contents }),
      });
      if (response.ok && response.body) {
        geminiResponse = response;
        break;
      }
      lastDetail = await response.text();
      if (response.status !== 503 && response.status !== 429) break;
    }

    if (!geminiResponse?.body) {
      res.write(`data: ${JSON.stringify({ type: "error", message: `Gemini request failed. ${lastDetail || "All configured models are temporarily unavailable."}` })}\n\n`);
      return res.end();
    }

    let responseText = "";
    const decoder = new TextDecoder();
    let buffer = "";
    for await (const chunk of geminiResponse.body as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = JSON.parse(line.slice(6)) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
        if (text) {
          responseText += text;
          res.write(`data: ${JSON.stringify({ type: "chunk", text })}\n\n`);
        }
      }
    }
    await prisma.message.create({ data: { conversationId, role: "assistant", content: responseText } });
    await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    return res.end();
  }

  if (process.env.AI_PROVIDER === "ollama") {
    const ollamaResponse = await fetch(`${process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434"}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OLLAMA_MODEL ?? "llama3.2:3b",
        stream: true,
        messages: [
          { role: "system", content: systemPrompt },
          ...history,
          { role: "user", content: message },
        ],
      }),
    });

    if (!ollamaResponse.ok || !ollamaResponse.body) {
      const detail = await ollamaResponse.text();
      res.write(`data: ${JSON.stringify({ type: "error", message: `Ollama is unavailable. Start Ollama and install the configured model. ${detail}` })}\n\n`);
      return res.end();
    }

    let responseText = "";
    const decoder = new TextDecoder();
    let buffer = "";
    for await (const chunk of ollamaResponse.body as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const data = JSON.parse(line) as { message?: { content?: string }; done?: boolean };
        const text = data.message?.content ?? "";
        if (text) {
          responseText += text;
          res.write(`data: ${JSON.stringify({ type: "chunk", text })}\n\n`);
        }
      }
    }
    await prisma.message.create({ data: { conversationId, role: "assistant", content: responseText } });
    await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    return res.end();
  }

  const messages: Anthropic.MessageParam[] = [...history, { role: "user", content: userContent }];
  let assistantText = "";

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const stream = anthropic.messages.stream({
        model: "claude-sonnet-4-6",
        max_tokens: 4096,
        system: systemPrompt,
        tools: [...serverTools, ...toolDefinitions] as Anthropic.Tool[],
        messages,
      });

      stream.on("text", (chunk) => {
        assistantText += chunk;
        res.write(`data: ${JSON.stringify({ type: "chunk", text: chunk })}\n\n`);
      });

      const finalMessage = await stream.finalMessage();

      if (finalMessage.stop_reason === "tool_use") {
        const toolUseBlocks = finalMessage.content.filter(
          (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
        );
        // Only client tools (calculator/get_weather) land here - web_search is
        // executed server-side and already resolved before stop_reason is set.
        const clientToolUses = toolUseBlocks.filter((b) => b.name === "calculator" || b.name === "get_weather");

        if (clientToolUses.length === 0) break; // nothing left for us to do

        for (const tool of clientToolUses) {
          res.write(`data: ${JSON.stringify({ type: "tool_use", tool: tool.name, input: tool.input })}\n\n`);
        }

        const toolResults = await Promise.all(
          clientToolUses.map(async (tool) => ({
            type: "tool_result" as const,
            tool_use_id: tool.id,
            content: await executeTool(tool.name, tool.input as Record<string, unknown>),
          }))
        );

        messages.push({ role: "assistant", content: finalMessage.content });
        messages.push({ role: "user", content: toolResults });
        continue; // loop again so the model can use the tool results
      }

      break; // stop_reason was end_turn (or similar) - final answer is complete
    }

    await prisma.message.create({ data: { conversationId, role: "assistant", content: assistantText } });
    await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });

    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ type: "error", message: String(err) })}\n\n`);
    res.end();
  }
});

function buildSystemPrompt(chunks: { content: string; filename: string; score: number }[]): string {
  const base =
    "You are ChatVerse, a helpful, precise AI assistant. Use the calculator tool for arithmetic instead of computing in your head, use get_weather for current weather questions, and use web_search for anything requiring up-to-date information.";

  if (chunks.length === 0) return base;

  const context = chunks
    .map((c, i) => `[Source ${i + 1}: ${c.filename}]\n${c.content}`)
    .join("\n\n");

  return `${base}\n\nThe user has uploaded documents. Relevant excerpts are below - ground your answer in them when they're relevant to the question, and say so when they aren't:\n\n${context}`;
}
