import type OpenAI from "openai";
import { aiConfig } from "../config";
import { getOpenAI } from "../providers/openai";
import { getNim } from "../providers/nim";

/**
 * The embedding model active in the current mode. Chunks are tagged with this
 * at seed time and retrieval filters on it, so the 1536-dim OpenAI corpus and
 * the 4096-dim NIM nv-embed-v1 corpus coexist without ever mixing dimensions.
 */
export function currentEmbeddingModel(): string {
  return aiConfig.models.embedding;
}

function embeddingClient(): OpenAI | null {
  return aiConfig.nimMode ? getNim() : getOpenAI();
}

/**
 * NIM's nv-embed retrieval models require `input_type` ("query" for search
 * queries, "passage" for corpus chunks) — passed as an extra body param on
 * the OpenAI-compatible endpoint. OpenAI's own models ignore it (omitted).
 */
async function embed(texts: string[], inputType: "query" | "passage"): Promise<number[][]> {
  const client = embeddingClient();
  if (!client) throw new Error("No embedding provider configured for the current mode");

  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 100) {
    const batch = texts.slice(i, i + 100);
    const res = await client.embeddings.create({
      model: currentEmbeddingModel(),
      input: batch,
      ...(aiConfig.nimMode
        ? ({ input_type: inputType, truncate: "END" } as Record<string, unknown>)
        : {}),
    } as OpenAI.EmbeddingCreateParams);
    for (const d of res.data) out.push(d.embedding);
  }
  return out;
}

/** Embed a single search query. Returns null when no provider is configured. */
export async function embedText(text: string): Promise<number[] | null> {
  if (!aiConfig.embeddingsReady()) return null;
  const [vector] = await embed([text], "query");
  return vector ?? null;
}

/** Embed corpus passages in batches of ≤100 (seed script). */
export async function embedBatch(texts: string[]): Promise<number[][]> {
  return embed(texts, "passage");
}
