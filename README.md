# ChatVerse

A full-stack, ChatGPT-style AI chat application — real-time streaming responses, persistent multi-session conversation history, authentication, and multimodal (image) input.

## Why this project is portfolio-worthy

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

## Running it locally

### Backend
```bash
cd backend
npm install
cp .env.example .env        # add ANTHROPIC_API_KEY and GOOGLE_CLIENT_ID
npx prisma migrate dev --name init
npm run dev                 # http://localhost:4000
```

### Frontend
```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

To enable Google sign-in, create a Google OAuth 2.0 Web client, add `http://localhost:5173` as an authorized JavaScript origin, then set the same client ID as `GOOGLE_CLIENT_ID` in `backend/.env` and `VITE_GOOGLE_CLIENT_ID` in `frontend/.env`.

The frontend proxies `/api/*` to the backend during development (see `vite.config.ts`).

For a no-cost UI demonstration while Anthropic billing is unavailable, set `DEMO_MODE="true"` in `backend/.env` and restart the backend. This returns clearly labeled demo responses; it does not provide live AI generation.

To use a local Ollama model instead, install Ollama from https://ollama.com/download, run `ollama pull llama3.2:3b`, then set `AI_PROVIDER="ollama"` in `backend/.env` and restart the backend. ChatVerse will stream responses from `http://127.0.0.1:11434` without an API key.

## Deploying

Deploy the `frontend` folder to Vercel and deploy the `backend` folder to Render or Railway. Vercel should use `npm run build` with output directory `dist`, and set `VITE_API_URL` to the deployed backend URL. The backend should use build command `npm run build`, start command `npm start`, and set `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `AI_PROVIDER="gemini"`, and `CORS_ORIGIN` to the Vercel URL.

SQLite is suitable for local development but is not durable on most free cloud services. For production, use a hosted PostgreSQL database and change the Prisma datasource provider to `postgresql` before running migrations.

> **Note**: the first time you upload a document, `@xenova/transformers` downloads the embedding model (~90MB) from Hugging Face and caches it locally. This needs outbound internet access on first run only.

## Talking points for interviews

- **Streaming implementation**: explain why SSE was chosen over WebSockets for this use case (one-directional, HTTP-friendly, simpler infra) and how the client parses the `data:` event chunks incrementally.
- **The tool-use loop**: this is the part most portfolio projects skip. Be ready to explain why `stop_reason === "tool_use"` requires re-invoking the model with a `tool_result` message rather than treating the first tool call as the end of the turn, and why web search doesn't need this (it's a server-side tool Anthropic executes internally, so the model streams straight through to text).
- **RAG design choices**: local embeddings (no second API dependency/cost) vs. an embeddings API; brute-force cosine similarity vs. a real vector index, and at what corpus size that stops being fine (a few thousand chunks) — good setup for a "how would you scale this" question.
- **Schema design**: `User → Conversation → Message`, `Document → Chunk`, all with cascading deletes, and why titles are auto-derived from the first message rather than requiring user input.
- **Security**: password hashing, JWT expiry, per-user data isolation enforced at the query level (`where: { userId: req.userId }` on every read) — including on RAG retrieval, so one user's documents never leak into another's answers.
- **Trade-offs made for v1**: SQLite over Postgres (swap is a one-line config + `prisma migrate`), no rate limiting yet, single LLM provider (by choice, for this iteration) — good material for a "what would you add next" answer.

## Roadmap (good next features to add and mention as future work)
- Rate limiting per user
- Message editing / regenerate response
- Long-term user memory across conversations (facts remembered cross-thread, like RuNova's user memory)
- Input/output safety guardrails (prompt injection detection, PII redaction)
- Swap brute-force cosine similarity for a real vector index (pgvector/Pinecone/Qdrant) at scale
- Multi-provider model gateway (Claude/GPT/Gemini toggle with fallback)
- Deploy: backend on Render/Railway, frontend on Vercel, Postgres via Neon/Supabase


@ Copyright Direct copy is not permitted .
Owner :- Aditya Kumar Jha (Developer)
