import { aiConfig } from "./config";
import { getPerplexity } from "./providers/perplexity";
import { tavilySearch } from "./providers/tavily";
import type { AgentKey, GroundingResult, RouteDecision } from "./types";

const TIMEOUT_MS = 10_000;

/** Is a grounding provider configured for the current mode? */
export function groundingAvailable(): boolean {
  return aiConfig.nimMode ? aiConfig.has.tavily : aiConfig.has.perplexity;
}

/**
 * Should this request run the grounding stage?
 * Under NIM mode the Investment Agent ALWAYS grounds (two-step Tavily flow:
 * search first, results feed the reasoning call); other agents ground when
 * the router flags needsWebGrounding — same rule as the default mode.
 */
export function shouldGround(agent: AgentKey, decision: RouteDecision): boolean {
  if (!groundingAvailable()) return false;
  if (aiConfig.nimMode && agent === "investment") return true;
  return decision.needsWebGrounding;
}

async function groundViaPerplexity(
  message: string,
  entities: string[],
): Promise<GroundingResult | null> {
  const perplexity = getPerplexity();
  if (!perplexity) return null;

  const query =
    entities.length > 0 ? `${message}\n(Relevant entities: ${entities.join(", ")})` : message;

  const res = await perplexity.chat.completions.create(
    {
      model: aiConfig.models.grounding,
      max_tokens: 700,
      messages: [
        {
          role: "system",
          content:
            "You are a research assistant for an Indian personal-finance advisor. Return concise, current facts relevant to the question — prices, rates, index levels, recent policy/regulation changes — with figures and dates. India-focused. No advice, just facts.",
        },
        { role: "user", content: query },
      ],
    },
    { signal: AbortSignal.timeout(TIMEOUT_MS) },
  );

  const text = res.choices?.[0]?.message?.content?.trim();
  if (!text) return null;

  // Perplexity attaches citations in provider-specific fields — parse defensively.
  const raw = res as unknown as {
    citations?: unknown;
    search_results?: { url?: string }[];
  };
  const citations: string[] = [];
  if (Array.isArray(raw.citations)) {
    for (const c of raw.citations) if (typeof c === "string") citations.push(c);
  }
  if (Array.isArray(raw.search_results)) {
    for (const r of raw.search_results) if (r?.url) citations.push(r.url);
  }

  return { text, citations: [...new Set(citations)].slice(0, 8) };
}

/**
 * Internet grounding — live market/news/rates.
 * NIM mode → Tavily search; default mode → Perplexity Sonar Pro.
 * Returns null on any failure or when unconfigured; the pipeline continues.
 */
export async function ground(message: string, entities: string[]): Promise<GroundingResult | null> {
  if (aiConfig.nimMode) {
    const query =
      entities.length > 0 ? `${message} (${entities.join(", ")})` : message;
    return tavilySearch(query);
  }
  return groundViaPerplexity(message, entities);
}
