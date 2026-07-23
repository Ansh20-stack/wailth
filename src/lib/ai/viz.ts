import type { VizPayload } from "./types";

/**
 * Deterministic chart building from tool results. Pure functions — the chart
 * a user sees is derived from the same data the model reasoned over, so a
 * flaky model can never render a wrong chart.
 *
 * Returns null for non-chartable tools or unexpected result shapes (defensive:
 * a viz must never break a turn).
 */

const MAX_ALLOCATION_ITEMS = 8;

function asNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function buildAllocation(result: unknown): VizPayload | null {
  const r = result as { month?: string; categories?: { category?: string; total?: number; percentage?: number }[] };
  if (!Array.isArray(r?.categories) || r.categories.length === 0) return null;

  const valid = r.categories
    .filter((c) => typeof c.category === "string" && asNumber(c.total) !== null)
    .map((c) => ({ label: c.category as string, value: c.total as number, pct: asNumber(c.percentage) ?? 0 }));
  if (valid.length === 0) return null;

  const top = valid.slice(0, MAX_ALLOCATION_ITEMS);
  const rest = valid.slice(MAX_ALLOCATION_ITEMS);
  if (rest.length > 0) {
    top.push({
      label: "Other",
      value: rest.reduce((s, c) => s + c.value, 0),
      pct: rest.reduce((s, c) => s + c.pct, 0),
    });
  }
  return { kind: "allocation", title: `Spending by category — ${r.month ?? ""}`.trim(), items: top };
}

function buildIncomeExpense(result: unknown): VizPayload | null {
  const rows = result as { label?: string; income?: number; expenses?: number }[];
  if (!Array.isArray(rows) || rows.length < 2) return null;
  const months = rows
    .filter((m) => typeof m.label === "string" && asNumber(m.income) !== null && asNumber(m.expenses) !== null)
    .map((m) => ({ label: m.label as string, income: m.income as number, expenses: m.expenses as number }));
  if (months.length < 2) return null;
  return { kind: "income_expense", title: `Income vs expenses — last ${months.length} months`, months };
}

function buildTrend(result: unknown): VizPayload | null {
  const r = result as { history?: { label?: string; value?: number }[] };
  if (!Array.isArray(r?.history) || r.history.length < 2) return null;
  const points = r.history
    .filter((p) => typeof p.label === "string" && asNumber(p.value) !== null)
    .map((p) => ({ label: p.label as string, value: p.value as number }));
  if (points.length < 2) return null;
  return { kind: "trend", title: "Net worth — last 12 months", points };
}

function buildLimitGauge(result: unknown): VizPayload | null {
  const r = result as { deductionUsable?: number; limit?: number; remainingHeadroom?: number };
  const used = asNumber(r?.deductionUsable);
  const limit = asNumber(r?.limit);
  if (used === null || limit === null || limit <= 0) return null;
  const headroom = asNumber(r?.remainingHeadroom);
  return {
    kind: "limit_gauge",
    title: "Section 80C utilization (this FY)",
    used,
    limit,
    note: headroom !== null ? `₹${headroom.toLocaleString("en-IN")} of headroom left` : undefined,
  };
}

function buildRegimeCompare(result: unknown): VizPayload | null {
  const r = result as {
    old?: { totalTax?: number };
    new?: { totalTax?: number };
    recommended?: string;
  };
  const oldTax = asNumber(r?.old?.totalTax);
  const newTax = asNumber(r?.new?.totalTax);
  if (oldTax === null || newTax === null) return null;
  return {
    kind: "regime_compare",
    title: "Old vs new tax regime — annual liability",
    oldTax,
    newTax,
    recommended: r.recommended === "old" ? "old" : "new",
  };
}

const BUILDERS: Record<string, (result: unknown) => VizPayload | null> = {
  get_spending_by_category: buildAllocation,
  get_monthly_history: buildIncomeExpense,
  get_net_worth: buildTrend,
  calc_80c_utilization: buildLimitGauge,
  compare_tax_regimes: buildRegimeCompare,
};

/** Build a chart payload for a successful tool call, or null. Never throws. */
export function buildViz(toolName: string, result: unknown): VizPayload | null {
  try {
    return BUILDERS[toolName]?.(result) ?? null;
  } catch {
    return null;
  }
}

const MAX_VIZ_PER_MESSAGE = 3;

/** Dedupe by kind (last occurrence wins — e.g. sensitivity re-runs), cap count. */
export function consolidateVizzes(vizzes: VizPayload[]): VizPayload[] {
  const byKind = new Map<VizPayload["kind"], VizPayload>();
  for (const v of vizzes) byKind.set(v.kind, v);
  return [...byKind.values()].slice(0, MAX_VIZ_PER_MESSAGE);
}
