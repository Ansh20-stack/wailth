import { aiConfig } from "../config";
import type { GroundingResult } from "../types";

const TIMEOUT_MS = 10_000;

interface TavilyResponse {
  answer?: string;
  results?: { title?: string; url?: string; content?: string }[];
}

/** Parse a Tavily /search response into the pipeline's GroundingResult. */
export function parseTavilyResponse(data: TavilyResponse): GroundingResult | null {
  const bullets = (data.results ?? [])
    .slice(0, 5)
    .map((r) => `- ${r.title ?? "Result"}: ${(r.content ?? "").slice(0, 400)}`)
    .filter((b) => b.length > 12);

  const text = [data.answer?.trim(), bullets.join("\n")].filter(Boolean).join("\n\n");
  if (!text) return null;

  const citations = [
    ...new Set((data.results ?? []).map((r) => r.url).filter((u): u is string => Boolean(u))),
  ].slice(0, 8);

  return { text, citations };
}

/**
 * Tavily web search — the grounding provider under NIM mode.
 * Returns null on any failure or when unconfigured; the pipeline continues.
 */
export async function tavilySearch(query: string): Promise<GroundingResult | null> {
  if (!aiConfig.has.tavily) return null;

  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: aiConfig.keys.tavily,
      query,
      search_depth: "basic",
      max_results: 5,
      include_answer: true,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) return null;

  return parseTavilyResponse((await res.json()) as TavilyResponse);
}
