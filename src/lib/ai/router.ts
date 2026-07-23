import { z } from "zod";
import { aiConfig } from "./config";
import { getGemini } from "./providers/gemini";
import { getAnthropic } from "./providers/anthropic";
import { getNim } from "./providers/nim";
import type { HistoryMessage, RouteDecision } from "./types";

const RouteDecisionSchema = z.object({
  agent: z.enum(["forecasting", "investment", "spending", "general"]),
  entities: z.array(z.string()).max(10).default([]),
  needsWebGrounding: z.boolean().default(false),
});

const ROUTER_INSTRUCTIONS = `Classify a user question for an Indian personal-finance advisor into exactly one agent:
- "forecasting": projections, retirement, goals, timelines, "can I afford X by year Y"
- "investment": portfolio, SIPs, mutual funds, stocks, ELSS/PPF choices, capital gains, tax-saving investments, tax regimes
- "spending": budgets, expenses, transactions, subscriptions, cash flow, savings rate
- "general": greetings, mixed/unclear topics, account questions, anything else

Also extract entities (amounts, instruments like "ELSS"/"PPF", tax sections like "80C", horizons like "10 years") and decide needsWebGrounding: true only if answering well requires live external data (current prices, market news, interest/repo rates, recent regulation changes).`;

const TIMEOUT_MS = 3000;

async function routeViaGemini(message: string): Promise<RouteDecision | null> {
  const gemini = getGemini();
  if (!gemini) return null;
  const res = await gemini.models.generateContent({
    model: aiConfig.models.router,
    contents: `${ROUTER_INSTRUCTIONS}\n\nQuestion: ${JSON.stringify(message)}`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "object",
        properties: {
          agent: { type: "string", enum: ["forecasting", "investment", "spending", "general"] },
          entities: { type: "array", items: { type: "string" } },
          needsWebGrounding: { type: "boolean" },
        },
        required: ["agent", "entities", "needsWebGrounding"],
      },
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    },
  });
  return RouteDecisionSchema.parse(JSON.parse(res.text ?? "{}"));
}

async function routeViaHaiku(message: string): Promise<RouteDecision | null> {
  const anthropic = getAnthropic();
  if (!anthropic) return null;
  const res = await anthropic.messages.create(
    {
      model: aiConfig.models.routerFallback,
      max_tokens: 300,
      system: ROUTER_INSTRUCTIONS,
      tools: [
        {
          name: "classify",
          description: "Report the classification of the user question.",
          strict: true,
          input_schema: {
            type: "object",
            properties: {
              agent: {
                type: "string",
                enum: ["forecasting", "investment", "spending", "general"],
              },
              entities: { type: "array", items: { type: "string" } },
              needsWebGrounding: { type: "boolean" },
            },
            required: ["agent", "entities", "needsWebGrounding"],
            additionalProperties: false,
          },
        },
      ],
      tool_choice: { type: "tool", name: "classify" },
      messages: [{ role: "user", content: message }],
    },
    { signal: AbortSignal.timeout(TIMEOUT_MS) },
  );
  const toolUse = res.content.find((b) => b.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") return null;
  return RouteDecisionSchema.parse(toolUse.input);
}

/** Strip markdown code fences that open-weight models often wrap JSON in. */
function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced ? fenced[1] : text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  return start >= 0 && end > start ? candidate.slice(start, end + 1) : candidate;
}

/** NIM tier: llama-3.3-70b via the OpenAI-compatible endpoint, JSON-in-prompt. */
async function routeViaNim(message: string): Promise<RouteDecision | null> {
  const nim = getNim();
  if (!nim) return null;
  const res = await nim.chat.completions.create(
    {
      model: aiConfig.models.router,
      max_tokens: 300,
      temperature: 0,
      messages: [
        {
          role: "system",
          content:
            ROUTER_INSTRUCTIONS +
            '\n\nRespond with ONLY a JSON object, no prose, no code fences: {"agent": "...", "entities": [...], "needsWebGrounding": true|false}',
        },
        { role: "user", content: message },
      ],
    },
    // Wider than TIMEOUT_MS (limiter queue) but tight enough that a congested
    // NIM doesn't stall the whole request — keyword fallback is cheap.
    { signal: AbortSignal.timeout(6_000) },
  );
  const text = res.choices[0]?.message?.content;
  if (!text) return null;
  return RouteDecisionSchema.parse(JSON.parse(extractJson(text)));
}

function routeViaKeywords(message: string): RouteDecision {
  const q = message.toLowerCase();
  let agent: RouteDecision["agent"] = "general";
  if (/forecast|project|retire|goal|afford|corpus|by \d{4}|in \d+ years/.test(q)) {
    agent = "forecasting";
  } else if (/invest|sip|fund|stock|equity|elss|ppf|nps|80c|80d|ltcg|stcg|tax|regime|gold/.test(q)) {
    agent = "investment";
  } else if (/spend|budget|expense|subscription|transaction|cash ?flow|saving/.test(q)) {
    agent = "spending";
  }
  return {
    agent,
    entities: [],
    needsWebGrounding: /price|market|nifty|sensex|rate|news|today|current/i.test(q),
  };
}

export interface RouteOutcome {
  decision: RouteDecision;
  provider: "gemini" | "nim" | "fallback:haiku" | "fallback:keyword";
  error?: string;
}

/**
 * Route the question. Never throws.
 * Default mode: Gemini → Haiku → keyword heuristic.
 * NIM mode:     llama-3.3-70b (NIM) → keyword heuristic.
 */
export async function route(message: string, _history: HistoryMessage[]): Promise<RouteOutcome> {
  let firstError: string | undefined;

  if (aiConfig.nimMode) {
    try {
      const decision = await routeViaNim(message);
      if (decision) return { decision, provider: "nim" };
    } catch (err) {
      firstError = err instanceof Error ? err.message : String(err);
    }
    return { decision: routeViaKeywords(message), provider: "fallback:keyword", error: firstError };
  }

  try {
    const decision = await routeViaGemini(message);
    if (decision) return { decision, provider: "gemini" };
  } catch (err) {
    firstError = err instanceof Error ? err.message : String(err);
  }
  try {
    const decision = await routeViaHaiku(message);
    if (decision) return { decision, provider: "fallback:haiku", error: firstError };
  } catch (err) {
    firstError ??= err instanceof Error ? err.message : String(err);
  }
  return { decision: routeViaKeywords(message), provider: "fallback:keyword", error: firstError };
}
