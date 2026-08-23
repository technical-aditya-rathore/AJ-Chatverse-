import { Router } from "express";
import multer from "multer";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { extractText, chunkText } from "../lib/documentProcessing.js";
import { embedBatch } from "../lib/embeddings.js";

export const documentsRouter = Router();
documentsRouter.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB per file
});

const SUPPORTED_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
  "text/csv",
]);

documentsRouter.get("/", async (req: AuthedRequest, res) => {
  const documents = await prisma.document.findMany({
    where: { userId: req.userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, filename: true, mimeType: true, status: true, createdAt: true },
  });
  res.json({ documents });
});

documentsRouter.post("/", upload.single("file"), async (req: AuthedRequest, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: "No file uploaded" });

  const isSupported = SUPPORTED_TYPES.has(file.mimetype) || /\.(txt|md|csv|pdf|docx)$/i.test(file.originalname);
  if (!isSupported) {
    return res.status(400).json({ error: "Unsupported file type. Use PDF, DOCX, TXT, MD, or CSV." });
  }

  const document = await prisma.document.create({
    data: {
      userId: req.userId as string,
      filename: file.originalname,
      mimeType: file.mimetype || "text/plain",
      status: "processing",
    },
  });

  // Respond immediately with "processing" status; embedding happens in the
  // background so a large PDF doesn't hold the HTTP request open for a minute.
  res.status(202).json({ document });

  processDocument(document.id, file.buffer, file.mimetype, file.originalname).catch(async (err) => {
    console.error(`Failed to process document ${document.id}:`, err);
    await prisma.document.update({ where: { id: document.id }, data: { status: "failed" } });
  });
});

async function processDocument(documentId: string, buffer: Buffer, mimeType: string, filename: string) {
  const text = await extractText(buffer, mimeType, filename);
  const chunks = chunkText(text);

  if (chunks.length === 0) {
    await prisma.document.update({ where: { id: documentId }, data: { status: "failed" } });
    return;
  }

  const embeddings = await embedBatch(chunks.map((c) => c.content));

  await prisma.chunk.createMany({
    data: chunks.map((c, i) => ({
      documentId,
      content: c.content,
      chunkIndex: c.index,
      embedding: JSON.stringify(embeddings[i]),
    })),
  });

  await prisma.document.update({ where: { id: documentId }, data: { status: "ready" } });
}

documentsRouter.delete("/:id", async (req: AuthedRequest, res) => {
  const document = await prisma.document.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!document) return res.status(404).json({ error: "Document not found" });

  await prisma.document.delete({ where: { id: document.id } });
  res.status(204).send();
});
