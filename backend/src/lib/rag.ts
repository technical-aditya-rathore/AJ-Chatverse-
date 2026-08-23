import { prisma } from "./prisma.js";
import { embedText, cosineSimilarity } from "./embeddings.js";

export interface RetrievedChunk {
  content: string;
  filename: string;
  score: number;
}

// Retrieves the top-k most relevant chunks across all of a user's ready documents.
// Brute-force cosine similarity — fine up to a few thousand chunks; beyond that,
// swap this for a real vector index (pgvector, Pinecone, Qdrant).
export async function retrieveRelevantChunks(
  userId: string,
  query: string,
  topK = 5
): Promise<RetrievedChunk[]> {
  const documents = await prisma.document.findMany({
    where: { userId, status: "ready" },
    include: { chunks: true },
  });

  type ChunkWithSource = { filename: string; content: string; embedding: number[] };

  const allChunks: ChunkWithSource[] = documents.flatMap((doc: (typeof documents)[number]) =>
    doc.chunks.map((c: (typeof doc.chunks)[number]) => ({
      filename: doc.filename,
      content: c.content,
      embedding: JSON.parse(c.embedding) as number[],
    }))
  );
  if (allChunks.length === 0) return [];

  const queryEmbedding = await embedText(query);

  const scored: RetrievedChunk[] = allChunks
    .map((c) => ({ content: c.content, filename: c.filename, score: cosineSimilarity(queryEmbedding, c.embedding) }))
    .sort((a: RetrievedChunk, b: RetrievedChunk) => b.score - a.score);

  // Only return chunks that clear a minimum relevance bar, so unrelated documents
  // don't pollute context on queries that have nothing to do with them.
  return scored.filter((c: RetrievedChunk) => c.score > 0.3).slice(0, topK);
}
