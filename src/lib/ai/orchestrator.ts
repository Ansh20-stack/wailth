import { aiConfig } from "./config";
import { route } from "./router";
import { ground, shouldGround } from "./grounding";
import { searchRegulatoryCorpus } from "./rag/retrieval";
import { getUserMemories } from "./memory";
import { assembleContextPack, compressHistory } from "./context";
import { runSynthesis, type SynthesisResult } from "./synthesis";
import { lintAnswer, lintFeedback, type MandatoryFigure } from "./lint";
import { PipelineTracer } from "./trace";
import {
  currentMonth,
  getMonthlyHistory,
  getNetWorth,
  getSpendingByCategory,
  getTransactionSummary,
  prevMonth,
} from "@/lib/financial-data";
import { compareTaxRegimes } from "./tools/tax";
import { buildViz } from "./viz";
import { buildLockInFacts } from "./lockin";
import type { VizPayload } from "./types";
import type { GroundingResult, PipelineInput, RagChunk, StreamEvent } from "./types";

/**
 * Pre-computed old-vs-new regime picture for the investment agent.
 * Estimates annual income from transaction history, then compares regimes
 * at zero deductions and at the full ₹1.5L 80C — answering the load-bearing
 * question "does 80C investing even reduce this user's tax?" without relying
 * on the synthesis model to chain the tool calls itself.
 */
async function buildRegimeAnalysis(): Promise<string | null> {
  const history = await getMonthlyHistory(12);
  const withIncome = history.filter((m) => m.income > 0);
  if (withIncome.length === 0) return null;

  const avgMonthly = withIncome.reduce((s, m) => s + m.income, 0) / withIncome.length;
  const annualIncome = Math.round(avgMonthly * 12);

  const noDeductions = compareTaxRegimes({ grossIncome: annualIncome, isSalaried: true });
  const full80C = compareTaxRegimes({
    grossIncome: annualIncome,
    deduction80C: 150_000,
    isSalaried: true,
  });

  const fmt = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  const helps = full80C.old.totalTax < noDeductions.new.totalTax;
  const verdict = helps
    ? `Old regime with full 80C beats the new regime by ${fmt(noDeductions.new.totalTax - full80C.old.totalTax)}/yr — 80C investing has a real tax payoff for this user.`
    : `Even with the full ₹1.5L 80C, the old regime (${fmt(full80C.old.totalTax)}) does NOT beat the new regime (${fmt(noDeductions.new.totalTax)}) at this income. The tax rationale for 80C investing does not apply — evaluate tax-saver instruments on their own merits only.`;

  return [
    `Estimated annual gross income (from ${withIncome.length} months of history): ${fmt(annualIncome)}.`,
    `New regime tax (no deductions needed): ${fmt(noDeductions.new.totalTax)}.`,
    `Old regime tax with ZERO deductions: ${fmt(noDeductions.old.totalTax)}; with full ₹1.5L 80C: ${fmt(full80C.old.totalTax)}.`,
    `Verdict: ${verdict}`,
  ].join("\n");
}

/**
 * Headline figures a successful tool computed that the answer MUST surface.
 * The demonstrated failure: project_goal returns requiredMonthlySip, the model
 * writes a whole retirement analysis, and omits the actual SIP number. Only
 * figures that ARE the answer to the question go here — over-enforcing would
 * cause false revises.
 */
function mandatoryFigures(toolOutputs: string[]): MandatoryFigure[] {
  const out: MandatoryFigure[] = [];
  for (const json of toolOutputs) {
    let r: Record<string, unknown>;
    try {
      r = JSON.parse(json) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (typeof r.requiredMonthlySip === "number" && r.requiredMonthlySip > 0) {
      out.push({ label: "required monthly SIP", value: r.requiredMonthlySip });
    }
  }
  return out;
}

export interface OrchestratorResult {
  synthesis: SynthesisResult;
  agentKey: string;
  tracer: PipelineTracer;
  /** Prefetched charts (orchestrator-emitted) + charts from synthesis tools. */
  vizzes: VizPayload[];
}

/**
 * The "semantic kernel": sequences the pipeline stages with per-stage error
 * isolation and telemetry. Yields StreamEvents for the SSE transport;
 * returns the final synthesis result for persistence.
 *
 * Stage order: router → parallel(grounding, RAG, memory, snapshot) →
 * context assembly → Claude synthesis (specialized agent + tools).
 */
export async function* runPipeline(
  input: PipelineInput,
  userName: string | null,
  signal?: AbortSignal,
): AsyncGenerator<StreamEvent, OrchestratorResult> {
  const tracer = new PipelineTracer(input.userId, input.conversationId);

  // ── Stage 1+2 overlapped: everything that does NOT depend on the route
  // (memory, financial snapshot, RAG retrieval) starts immediately, in
  // parallel with the router call — a congested router no longer serially
  // delays the knowledge stage.
  yield { type: "stage", stage: "router" };
  const month = currentMonth();

  const ragPromise = aiConfig.embeddingsReady()
    ? tracer.timed("rag", "pgvector", () => searchRegulatoryCorpus(input.message, 5), {
        model: aiConfig.models.embedding,
      })
    : Promise.resolve([] as RagChunk[]);
  const memoriesPromise = tracer.timed("memory", "postgres", () => getUserMemories(input.userId));
  const snapshotPromise = tracer.timed("snapshot", "postgres", async () => {
    const [netWorth, summary] = await Promise.all([
      getNetWorth(),
      getTransactionSummary(input.userId, month),
    ]);
    return { netWorth, income: summary.totalIncome, expenses: summary.totalExpenses };
  });

  // Spending-breakdown prefetch: for "where did my money go"-shaped questions,
  // fetch the real category data server-side (same pattern as the regime
  // pre-computation). The data lands in the context pack — so the model can
  // never fabricate "illustrative" categories — and the allocation chart is
  // emitted deterministically even if the model skips the tool.
  const wantsBreakdown = /where .*(money|spen[dt])|spent on|break ?down|categor/i.test(input.message);
  const breakdownMonth = /last month/i.test(input.message) ? prevMonth(month) : month;
  const breakdownPromise = wantsBreakdown
    ? getSpendingByCategory(input.userId, breakdownMonth).catch(() => null)
    : Promise.resolve(null);

  // Lock-in prefetch: for sell/withdraw questions, pre-compute whether the
  // user's holdings are actually sellable (ELSS 36-month lock-in etc.) so the
  // "sale is impossible" verdict is a served fact, not model reasoning.
  const lockInPromise = buildLockInFacts(input.message).catch(() => null);

  const routeStart = Date.now();
  const { decision, provider: routeProvider, error: routeError } = await route(
    input.message,
    input.history,
  );
  tracer.add({
    stage: "router",
    provider: routeProvider,
    model:
      routeProvider === "gemini" || routeProvider === "nim"
        ? aiConfig.models.router
        : routeProvider === "fallback:haiku"
          ? aiConfig.models.routerFallback
          : undefined,
    latencyMs: Date.now() - routeStart,
    ok: true,
    error: routeError,
  });
  yield { type: "route", agent: decision.agent, entities: decision.entities };

  // Route-dependent work starts as soon as the decision lands.
  const wantGrounding = shouldGround(decision.agent, decision);
  const groundingProvider = aiConfig.nimMode ? "tavily" : "perplexity";
  if (wantGrounding) yield { type: "stage", stage: "grounding" };
  yield { type: "stage", stage: "rag" };

  const [groundingRes, ragRes, memoriesRes, snapshotRes, regimeRes, breakdownRes, lockInRes] =
    await Promise.allSettled([
    wantGrounding
      ? tracer.timed("grounding", groundingProvider, () => ground(input.message, decision.entities), {
          model: aiConfig.models.grounding,
        })
      : Promise.resolve(null),
    ragPromise,
    memoriesPromise,
    snapshotPromise,
    // Deterministic regime pre-computation for the investment agent — pure
    // calculator math, no LLM call. Injected into the context pack so the
    // regime-first rule never depends on the model chaining tool calls itself.
    decision.agent === "investment"
      ? buildRegimeAnalysis()
      : Promise.resolve(null),
    breakdownPromise,
    lockInPromise,
  ]);

  const grounding: GroundingResult | null =
    groundingRes.status === "fulfilled" ? groundingRes.value : null;
  const ragChunks: RagChunk[] = ragRes.status === "fulfilled" ? ragRes.value : [];
  const memories: string[] = memoriesRes.status === "fulfilled" ? memoriesRes.value : [];
  const snapshot =
    snapshotRes.status === "fulfilled"
      ? { ...snapshotRes.value, month }
      : { netWorth: null, income: null, expenses: null, month };
  const regimeAnalysis: string | null = regimeRes.status === "fulfilled" ? regimeRes.value : null;
  const breakdown = breakdownRes.status === "fulfilled" ? breakdownRes.value : null;
  const lockInFacts: string | null = lockInRes.status === "fulfilled" ? lockInRes.value : null;

  // Emit the guaranteed allocation chart + hand the real numbers to the model.
  const prefetchedVizzes: VizPayload[] = [];
  let spendingBreakdown: string | null = null;
  if (breakdown && breakdown.length > 0) {
    const viz = buildViz("get_spending_by_category", { month: breakdownMonth, categories: breakdown });
    if (viz) {
      prefetchedVizzes.push(viz);
      yield { type: "viz", viz };
    }
    spendingBreakdown =
      `Spending by category for ${breakdownMonth} (a chart of this is already shown to the user — reference it, don't repeat it as a table):\n` +
      breakdown
        .map((c) => `- ${c.category}: ₹${Math.round(c.total).toLocaleString("en-IN")} (${c.percentage}%)`)
        .join("\n");
  }

  if (!wantGrounding) {
    tracer.add({ stage: "grounding", provider: "skipped", latencyMs: 0, ok: true });
  }
  if (!aiConfig.embeddingsReady()) {
    tracer.add({ stage: "rag", provider: "skipped", latencyMs: 0, ok: true });
  }

  // ── Stage 3: context management (LLM compression or local truncation) ───────
  yield { type: "stage", stage: "context" };
  const contextReady = aiConfig.nimMode ? aiConfig.has.nvidia : aiConfig.has.openai;
  const contextProvider = contextReady ? (aiConfig.nimMode ? "nim" : "openai") : "local-truncation";
  let compressed;
  try {
    compressed = await tracer.timed(
      "context",
      contextProvider,
      () => compressHistory(input.history),
      { model: contextReady ? aiConfig.models.context : undefined },
    );
  } catch {
    compressed = { history: input.history.slice(-12), summary: null, usedOpenAI: false };
  }

  const contextPack = assembleContextPack({
    userName,
    memories,
    snapshot,
    ragChunks,
    grounding,
    conversationSummary: compressed.summary,
    regimeAnalysis,
    spendingBreakdown,
    lockInFacts,
  });

  // ── Stage 4: synthesis, gated by the deterministic answer linter ───────────
  // Prompt rules are probabilistic; the linter is the last gate. A draft that
  // trips it is silently regenerated once with the findings as feedback
  // (client discards the streamed draft on the "revise" event). A dirty
  // second draft ships anyway — an imperfect answer beats an error.
  yield { type: "stage", stage: "synthesis" };
  const synthStart = Date.now();
  let synthesis = yield* runSynthesis(
    decision.agent,
    contextPack,
    compressed.history,
    input.message,
    input.userId,
    signal,
  );
  tracer.add({
    stage: "synthesis",
    provider: aiConfig.nimMode ? "nim" : "anthropic",
    model: aiConfig.agentModel(decision.agent),
    latencyMs: Date.now() - synthStart,
    inputTokens: synthesis.usage.inputTokens,
    outputTokens: synthesis.usage.outputTokens,
    ok: true,
  });

  const haystack = [...synthesis.toolOutputs, contextPack, input.message].join("\n");
  const findings = lintAnswer({
    text: synthesis.text,
    haystack,
    mustInclude: mandatoryFigures(synthesis.toolOutputs),
  });
  if (findings.length > 0 && !signal?.aborted) {
    tracer.add({
      stage: "synthesis",
      provider: "lint",
      latencyMs: 0,
      ok: false,
      error: findings.map((f) => f.rule).join(","),
    });
    yield { type: "revise" };
    const retryStart = Date.now();
    const retry = yield* runSynthesis(
      decision.agent,
      `${contextPack}\n\n${lintFeedback(findings)}`,
      compressed.history,
      input.message,
      input.userId,
      signal,
    );
    tracer.add({
      stage: "synthesis",
      provider: `${aiConfig.nimMode ? "nim" : "anthropic"}:revise`,
      model: aiConfig.agentModel(decision.agent),
      latencyMs: Date.now() - retryStart,
      inputTokens: retry.usage.inputTokens,
      outputTokens: retry.usage.outputTokens,
      ok: true,
    });
    if (retry.text.trim()) {
      synthesis = {
        ...retry,
        // Keep the first pass's charts/tool record too — the retry may skip
        // re-calling tools whose data is already in its feedback context.
        vizzes: [...synthesis.vizzes, ...retry.vizzes],
        toolCalls: [...synthesis.toolCalls, ...retry.toolCalls],
      };
    }
  }

  return {
    synthesis,
    agentKey: decision.agent,
    tracer,
    vizzes: [...prefetchedVizzes, ...synthesis.vizzes],
  };
}
