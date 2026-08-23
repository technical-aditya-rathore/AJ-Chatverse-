import mammoth from "mammoth";
import { createRequire } from "node:module";

// pdf-parse's default export has a quirky CJS/debug-mode entrypoint that runs a
// self-test on `require`; importing the internal implementation directly avoids
// that. We're in an ESM package, so createRequire bridges to the CJS module.
const require = createRequire(import.meta.url);
const pdfParse: (buf: Buffer) => Promise<{ text: string }> = require("pdf-parse/lib/pdf-parse.js");

export async function extractText(buffer: Buffer, mimeType: string, filename: string): Promise<string> {
  if (mimeType === "application/pdf") {
    const result = await pdfParse(buffer);
    return result.text;
  }
  if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    filename.endsWith(".docx")
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }
  // Plain text, markdown, csv, etc.
  return buffer.toString("utf-8");
}

interface Chunk {
  content: string;
  index: number;
}

// Simple fixed-size chunker with overlap — enough context per chunk for
// retrieval without needing sentence-boundary detection.
export function chunkText(text: string, chunkSize = 800, overlap = 150): Chunk[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  const chunks: Chunk[] = [];
  let start = 0;
  let index = 0;

  while (start < cleaned.length) {
    const end = Math.min(start + chunkSize, cleaned.length);
    const content = cleaned.slice(start, end).trim();
    if (content.length > 20) {
      chunks.push({ content, index: index++ });
    }
    if (end === cleaned.length) break;
    start = end - overlap;
  }

  return chunks;
}
