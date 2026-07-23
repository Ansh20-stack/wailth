export type AgentKey = "forecasting" | "investment" | "spending" | "general";

export type PipelineStage =
  | "router"
  | "grounding"
  | "rag"
  | "memory"
  | "snapshot"
  | "context"
  | "synthesis";

export interface RouteDecision {
  agent: AgentKey;
  /** Amounts, instruments, tax sections, horizons mentioned in the question. */
  entities: string[];
  needsWebGrounding: boolean;
}

export interface GroundingResult {
  text: string;
  citations: string[];
}

export interface RagChunk {
  docSlug: string;
  heading: string;
  content: string;
  score: number;
}

export interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface PipelineInput {
  userId: string;
  conversationId: string;
  message: string;
  history: HistoryMessage[];
}

/**
 * Chart payloads built deterministically from tool results (src/lib/ai/viz.ts)
 * and rendered as cards inside assistant messages.
 */
export type VizPayload =
  | { kind: "allocation"; title: string; items: { label: string; value: number; pct: number }[] }
  | { kind: "income_expense"; title: string; months: { label: string; income: number; expenses: number }[] }
  | { kind: "trend"; title: string; points: { label: string; value: number }[] }
  | { kind: "limit_gauge"; title: string; used: number; limit: number; note?: string }
  | { kind: "regime_compare"; title: string; oldTax: number; newTax: number; recommended: "old" | "new" };

/** Events yielded by the orchestrator and forwarded over SSE. */
export type StreamEvent =
  | { type: "stage"; stage: PipelineStage; detail?: string }
  | { type: "route"; agent: AgentKey; entities: string[] }
  | { type: "text"; delta: string }
  | { type: "tool"; name: string; phase: "start" | "end" }
  | { type: "viz"; viz: VizPayload }
  /** The draft failed the quality lint — client should discard streamed text; a regeneration follows. */
  | { type: "revise" }
  | { type: "done"; conversationId: string; messageId: string }
  | { type: "error"; message: string };

export interface TraceEntry {
  stage: PipelineStage;
  provider: string; // "gemini" | "perplexity" | "openai" | "anthropic" | "pgvector" | "skipped" | "fallback:haiku" | "fallback:keyword" | ...
  model?: string;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
  ok: boolean;
  error?: string;
}

export interface ToolCallSummary {
  name: string;
  input: unknown;
  ok: boolean;
}
