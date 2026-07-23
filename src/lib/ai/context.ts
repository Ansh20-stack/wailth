import { aiConfig } from "./config";
import { getOpenAI } from "./providers/openai";
import { getNim } from "./providers/nim";
import type { GroundingResult, HistoryMessage, RagChunk } from "./types";

/** Context-management client for the current mode (NIM → deepseek-v3). */
function contextClient() {
  return aiConfig.nimMode ? getNim() : getOpenAI();
}

const SUMMARIZE_ABOVE_EST_TOKENS = 2500;
const KEEP_RECENT = 6;
const TRUNCATE_FALLBACK = 12;

function estimateTokens(messages: HistoryMessage[]): number {
  return Math.ceil(messages.reduce((s, m) => s + m.content.length, 0) / 4);
}

export interface CompressedHistory {
  history: HistoryMessage[];
  summary: string | null;
  usedOpenAI: boolean;
}

/**
 * Context management: compress long histories to a summary + recent turns.
 * Default mode → GPT-4.1; NIM mode → deepseek-v3 on the NIM endpoint.
 * Without a provider, truncate to the last N messages instead.
 */
export async function compressHistory(history: HistoryMessage[]): Promise<CompressedHistory> {
  if (estimateTokens(history) <= SUMMARIZE_ABOVE_EST_TOKENS) {
    return { history, summary: null, usedOpenAI: false };
  }

  const client = contextClient();
  const older = history.slice(0, -KEEP_RECENT);
  const recent = history.slice(-KEEP_RECENT);

  if (!client) {
    return { history: history.slice(-TRUNCATE_FALLBACK), summary: null, usedOpenAI: false };
  }

  const transcript = older.map((m) => `${m.role === "user" ? "User" : "Advisor"}: ${m.content}`).join("\n\n");
  const res = await client.chat.completions.create(
    {
      model: aiConfig.models.context,
      max_tokens: 450,
      messages: [
        {
          role: "system",
          content:
            "Summarize this personal-finance advisory conversation in at most 300 words. Preserve: concrete financial facts and figures, decisions made, recommendations given, and open questions. Write in third person ('The user...'). No preamble.",
        },
        { role: "user", content: transcript },
      ],
    },
    { signal: AbortSignal.timeout(12_000) },
  );

  const summary = res.choices[0]?.message?.content?.trim() || null;
  return { history: recent, summary, usedOpenAI: true };
}

export interface ContextPackInput {
  userName: string | null;
  memories: string[];
  snapshot: { netWorth: number | null; month: string; income: number | null; expenses: number | null };
  ragChunks: RagChunk[];
  grounding: GroundingResult | null;
  conversationSummary: string | null;
  /** Pre-computed old-vs-new regime picture (investment agent only). */
  regimeAnalysis?: string | null;
  /** Prefetched category breakdown (spending-shaped questions). */
  spendingBreakdown?: string | null;
  /** Pre-computed lock-in status of holdings (sell/withdraw questions). */
  lockInFacts?: string | null;
}

/**
 * Assemble the delimited context pack that rides in the first user turn.
 * (Never in the system prompt — the system prompt must stay byte-stable.)
 */
export function assembleContextPack(input: ContextPackInput): string {
  const sections: string[] = [];

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  sections.push(`<today>${today}</today>`);

  sections.push(`<user_profile>${input.userName ? `Name: ${input.userName}` : "Name not set"}</user_profile>`);

  if (input.memories.length > 0) {
    sections.push(`<memories>\nKnown about this user from past conversations:\n${input.memories.map((m) => `- ${m}`).join("\n")}\n</memories>`);
  }

  const snap = input.snapshot;
  const snapLines = [
    snap.netWorth != null ? `Net worth: ₹${Math.round(snap.netWorth).toLocaleString("en-IN")}` : null,
    snap.income != null ? `${snap.month} income: ₹${Math.round(snap.income).toLocaleString("en-IN")}` : null,
    snap.expenses != null ? `${snap.month} expenses: ₹${Math.round(snap.expenses).toLocaleString("en-IN")}` : null,
  ].filter(Boolean);
  if (snapLines.length > 0) {
    sections.push(`<financial_snapshot>\n${snapLines.join("\n")}\n</financial_snapshot>`);
  }

  if (input.ragChunks.length > 0) {
    const blocks = input.ragChunks
      .map((c) => `[${c.docSlug} > ${c.heading}]\n${c.content}`)
      .join("\n\n");
    sections.push(`<regulatory_context>\nRelevant Indian tax/regulatory rules (cite these when used):\n${blocks}\n</regulatory_context>`);
  }

  if (input.grounding) {
    const cites = input.grounding.citations.length > 0 ? `\nSources: ${input.grounding.citations.join(", ")}` : "";
    sections.push(
      `<live_market_context>\nBackground facts from web search — use only for rates, prices, and rule changes. Do NOT recommend, name, or direct the user to third-party tools, calculators, products, or websites mentioned here; WAILTH's own tools cover those needs.\n${input.grounding.text}${cites}\n</live_market_context>`,
    );
  }

  if (input.spendingBreakdown) {
    sections.push(
      `<spending_breakdown>\nReal category data from the user's transactions — use THESE numbers, never invent or "project" categories:\n${input.spendingBreakdown}\n</spending_breakdown>`,
    );
  }

  if (input.regimeAnalysis) {
    sections.push(
      `<tax_regime_analysis>\nPre-computed from the user's actual income data. When advising on 80C or tax-saving investments, LEAD with this verdict — do not ask the user which regime they use before giving it.\n${input.regimeAnalysis}\n</tax_regime_analysis>`,
    );
  }

  if (input.lockInFacts) {
    sections.push(
      `<holding_lock_in>\nAuthoritative lock-in status, computed from the user's actual purchase dates. If a holding is LOCKED, the sale is impossible — say so plainly and do NOT quote any capital-gains/tax figure for it. This overrides any tax-calculation instinct.\n${input.lockInFacts}\n</holding_lock_in>`,
    );
  }

  if (input.conversationSummary) {
    sections.push(`<conversation_summary>\n${input.conversationSummary}\n</conversation_summary>`);
  }

  return sections.join("\n\n");
}
