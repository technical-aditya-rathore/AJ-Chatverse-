# ChatVerse

A full-stack, ChatGPT-style AI chat application — real-time streaming responses, persistent multi-session conversation history, authentication, and multimodal (image) input.



It's not a wrapper around a single API call — it demonstrates:
- **Real-time streaming** over Server-Sent Events (SSE), token-by-token, the same pattern production AI products use.
- **Persistent state**: every conversation and message is stored relationally (Prisma + SQLite), not just kept in browser memory.
- **Auth from scratch**: JWT-based signup/login with hashed passwords (bcrypt), not a third-party auth widget.
- **Multimodal input**: users can attach images, which are base64-encoded and sent to Claude's vision-capable API.
- **Retrieval-Augmented Generation (RAG)**: upload PDFs/DOCX/TXT/MD, get them chunked and embedded locally (no second API key needed), and have answers grounded in your own documents.
- **A real agentic tool-use loop**: Claude can call a server-side web search tool, plus two client-executed tools (calculator, weather) — with the multi-round tool-result loop implemented properly, not just a single-shot function call.
- **A pluggable LLM layer**: the chat route is structured so swapping providers (Claude → GPT-4, etc.) is a small, contained change, not a rewrite.
- **A typed, end-to-end stack**: TypeScript on both frontend and backend, Zod validation on every request boundary.

## Architecture

```
chatverse/
├── backend/          Express + TypeScript API
│   ├── src/routes/    auth, conversations, chat (SSE streaming + tools + RAG), documents
│   ├── src/lib/       prisma client, embeddings, document parsing/chunking, RAG retrieval, tools
│   ├── src/middleware/ JWT auth guard
│   └── prisma/schema.prisma   User, Conversation, Message, Document, Chunk models
└── frontend/         React + Vite + TypeScript + Tailwind
    ├── src/pages/     AuthPage, ChatPage
    ├── src/components/ Sidebar, DocumentsPanel, MessageBubble (markdown+code), ChatInput
    └── src/lib/api.ts  fetch client + SSE stream parser
```

**Request flow for a chat message:**
1. Frontend POSTs the message (+ any attachments) to `/api/chat`.
2. Backend runs a RAG lookup: embeds the query locally and retrieves the most relevant chunks from the user's ready documents (cosine similarity), injecting them into the system prompt if any clear the relevance bar.
3. Backend opens a streaming connection to Claude with both the server-side web search tool and the client tools (calculator, get_weather) available.
4. As tokens arrive, they're forwarded to the client over SSE. If Claude calls a client tool, the backend executes it, sends a `tool_use` SSE event (so the UI can show "Calculating..."), feeds the result back to Claude, and the loop continues until Claude produces a final answer — up to 5 rounds.
5. On completion, the full assistant response is persisted, and the sidebar/title update.

**Document upload flow (RAG):**
1. User uploads a PDF/DOCX/TXT/MD/CSV from the sidebar.
2. Backend responds immediately (`202 Accepted`, status `processing`) and extracts text + chunks it (800 chars, 150 overlap) in the background.
3. Each chunk is embedded locally via `Xenova/all-MiniLM-L6-v2` (no external API call) and stored with the raw vector as JSON.
4. Status flips to `ready`; the sidebar polls until it does. Future chat messages can now retrieve from it.




@ Copyright Direct copy is not permitted .
Owner :- Aditya Kumar Jha (Developer)
