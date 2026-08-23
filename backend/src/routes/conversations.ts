import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";

export const conversationsRouter = Router();
conversationsRouter.use(requireAuth);

// List all conversations for the sidebar (most recent first)
conversationsRouter.get("/", async (req: AuthedRequest, res) => {
  const conversations = await prisma.conversation.findMany({
    where: { userId: req.userId },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, createdAt: true, updatedAt: true },
  });
  res.json({ conversations });
});

// Fetch a single conversation with full message history
conversationsRouter.get("/:id", async (req: AuthedRequest, res) => {
  const conversation = await prisma.conversation.findFirst({
    where: { id: req.params.id, userId: req.userId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!conversation) return res.status(404).json({ error: "Conversation not found" });
  res.json({ conversation });
});

conversationsRouter.post("/", async (req: AuthedRequest, res) => {
  const conversation = await prisma.conversation.create({
    data: { userId: req.userId as string, title: "New chat" },
  });
  res.status(201).json({ conversation });
});

conversationsRouter.patch("/:id", async (req: AuthedRequest, res) => {
  const { title } = req.body as { title?: string };
  const conversation = await prisma.conversation.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!conversation) return res.status(404).json({ error: "Conversation not found" });

  const updated = await prisma.conversation.update({
    where: { id: conversation.id },
    data: { title: title?.slice(0, 80) ?? conversation.title },
  });
  res.json({ conversation: updated });
});

conversationsRouter.delete("/:id", async (req: AuthedRequest, res) => {
  const conversation = await prisma.conversation.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!conversation) return res.status(404).json({ error: "Conversation not found" });

  await prisma.conversation.delete({ where: { id: conversation.id } });
  res.status(204).send();
});
