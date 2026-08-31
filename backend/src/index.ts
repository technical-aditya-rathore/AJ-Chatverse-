import "dotenv/config";
import express from "express";
import cors from "cors";
import { authRouter } from "./routes/auth.js";
import { conversationsRouter } from "./routes/conversations.js";
import { chatRouter } from "./routes/chat.js";
import { documentsRouter } from "./routes/documents.js";

const app = express();
const allowedOrigins = [
  process.env.CORS_ORIGIN,
  "http://localhost:5173",
  "https://aj-chatverse.vercel.app",
].filter((origin): origin is string => Boolean(origin));

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "15mb" })); // generous limit to allow base64 image attachments

app.get("/", (_req, res) => res.json({ name: "ChatVerse API", status: "running", health: "/health" }));
app.get("/health", (_req, res) => res.json({ ok: true }));
app.get("/ping",(req,res)=>{res.status(200),json({message:"pong"})});
app.use("/api/auth", authRouter);
app.use("/api/conversations", conversationsRouter);
app.use("/api/chat", chatRouter);
app.use("/api/documents", documentsRouter);

// Centralized error handler as a safety net for anything routes don't catch.
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;
app.listen(PORT, () => {
  console.log(`chatverse backend listening on http://localhost:${PORT}`);
});
