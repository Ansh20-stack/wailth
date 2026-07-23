import { prisma } from "@/lib/prisma";
import type { RagChunk } from "../types";
import { currentEmbeddingModel, embedText } from "./embeddings";

const SCORE_FLOOR = 0.35;

/**
 * Cosine-similarity search over the regulatory corpus (pgvector).
 * Returns [] when embeddings are unavailable or nothing clears the floor —
 * callers treat an empty result as "no regulatory context", never an error.
 */
export async function searchRegulatoryCorpus(query: string, k = 5): Promise<RagChunk[]> {
  let embedding: number[] | null = null;
  try {
    embedding = await embedText(query);
  } catch {
    return [];
  }
  if (!embedding) return [];

  const vector = `[${embedding.join(",")}]`;
  try {
    const rows = await prisma.$queryRaw<
      { docSlug: string; heading: string; content: string; score: number }[]
    >`
      SELECT "docSlug", heading, content, 1 - (embedding <=> ${vector}::vector) AS score
      FROM "RegulatoryChunk"
      WHERE embedding IS NOT NULL
        AND "embeddingModel" = ${currentEmbeddingModel()}
      ORDER BY embedding <=> ${vector}::vector
      LIMIT ${k}
    `;
    return rows.filter((r) => Number(r.score) >= SCORE_FLOOR).map((r) => ({ ...r, score: Number(r.score) }));
  } catch {
    return [];
  }
}
