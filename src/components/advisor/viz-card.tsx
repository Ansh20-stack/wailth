"use client";

import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { VizPayload } from "@/lib/ai/types";

/**
 * Chart cards auto-attached to advisor answers, built deterministically from
 * tool results. Colors come from the validated --viz-* slots (globals.css);
 * every card carries a labeled legend/values (relief rule) and segmented
 * fills keep 2px surface gaps (dark-mode CVD floor obligation).
 */

const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

function inr(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function inrCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(1)}Cr`;
  if (abs >= 1_00_000) return `₹${(n / 1_00_000).toFixed(1)}L`;
  if (abs >= 1_000) return `₹${(n / 1_000).toFixed(0)}k`;
  return `₹${Math.round(n)}`;
}

function CardShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border/70 bg-card px-4 py-3.5">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}

// ─── allocation: segmented bar + legend (spending by category) ────────────────

function AllocationCard({ viz }: { viz: Extract<VizPayload, { kind: "allocation" }> }) {
  const total = viz.items.reduce((s, i) => s + i.value, 0);
  if (total <= 0) return null;
  return (
    <CardShell title={viz.title}>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden">
        {viz.items.map((item, i) => (
          <div
            key={item.label}
            title={`${item.label}: ${inr(item.value)} (${item.pct}%)`}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{
              width: `${Math.max((item.value / total) * 100, 1.5)}%`,
              background: `var(--viz-${SLOTS[i % SLOTS.length]})`,
            }}
          />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
        {viz.items.map((item, i) => (
          <div key={item.label} className="flex min-w-0 items-center gap-1.5 text-[12px]">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ background: `var(--viz-${SLOTS[i % SLOTS.length]})` }}
            />
            <span className="truncate text-muted-foreground">{item.label}</span>
            <span className="ml-auto shrink-0 font-medium tabular-nums">{inrCompact(item.value)}</span>
          </div>
        ))}
      </div>
    </CardShell>
  );
}

// ─── income_expense: grouped bars per month ───────────────────────────────────

function IncomeExpenseCard({ viz }: { viz: Extract<VizPayload, { kind: "income_expense" }> }) {
  const max = Math.max(...viz.months.flatMap((m) => [m.income, m.expenses]), 1);
  return (
    <CardShell title={viz.title}>
      <div className="flex gap-2">
        {viz.months.map((m) => (
          <div key={m.label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            {/* Fixed pixel height so the bars' percentage heights resolve. */}
            <div className="flex w-full items-end justify-center gap-[2px]" style={{ height: 80 }}>
              <div
                title={`${m.label} income: ${inr(m.income)}`}
                className="w-2/5 max-w-[14px] rounded-t-[4px]"
                style={{
                  height: `${Math.max((m.income / max) * 100, 2)}%`,
                  background: "var(--viz-income)",
                }}
              />
              <div
                title={`${m.label} expenses: ${inr(m.expenses)}`}
                className="w-2/5 max-w-[14px] rounded-t-[4px]"
                style={{
                  height: `${Math.max((m.expenses / max) * 100, 2)}%`,
                  background: "var(--viz-expense)",
                }}
              />
            </div>
            <span className="truncate text-[10px] text-muted-foreground">{m.label}</span>
          </div>
        ))}
      </div>
      <div className="mt-2.5 flex items-center gap-4 text-[12px]">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: "var(--viz-income)" }} />
          <span className="text-muted-foreground">Income</span>
          <span className="font-medium tabular-nums">
            {inrCompact(viz.months[viz.months.length - 1].income)}
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: "var(--viz-expense)" }} />
          <span className="text-muted-foreground">Expenses</span>
          <span className="font-medium tabular-nums">
            {inrCompact(viz.months[viz.months.length - 1].expenses)}
          </span>
        </span>
        <span className="ml-auto text-[11px] text-muted-foreground">latest month shown</span>
      </div>
    </CardShell>
  );
}

// ─── trend: net-worth area chart (single series — no legend needed) ───────────

function TrendCard({ viz }: { viz: Extract<VizPayload, { kind: "trend" }> }) {
  const first = viz.points[0]?.value ?? 0;
  const last = viz.points[viz.points.length - 1]?.value ?? 0;
  const pct = first > 0 ? (((last - first) / first) * 100).toFixed(1) : null;
  return (
    <CardShell title={viz.title}>
      <div className="mb-1 flex items-baseline gap-2">
        <span className="text-lg font-semibold tabular-nums">{inr(last)}</span>
        {pct && (
          <span className="text-[12px] font-medium text-muted-foreground">
            {last >= first ? "+" : ""}
            {pct}% over the period
          </span>
        )}
      </div>
      <div style={{ height: 110 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={viz.points} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id="vizTrendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.25} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              tick={{ fontSize: 10, fill: "currentColor", opacity: 0.55 }}
            />
            <YAxis hide domain={["dataMin", "dataMax"]} />
            <Tooltip
              formatter={(value) => [inr(Number(value)), "Net worth"]}
              contentStyle={{
                fontSize: 12,
                borderRadius: 8,
                border: "1px solid var(--border)",
                background: "var(--card)",
                color: "var(--card-foreground)",
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="var(--primary)"
              strokeWidth={2}
              fill="url(#vizTrendFill)"
              dot={false}
              activeDot={{ r: 4, fill: "var(--primary)" }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </CardShell>
  );
}

// ─── limit_gauge: 80C utilization progress ────────────────────────────────────

function LimitGaugeCard({ viz }: { viz: Extract<VizPayload, { kind: "limit_gauge" }> }) {
  const pct = Math.min((viz.used / viz.limit) * 100, 100);
  return (
    <CardShell title={viz.title}>
      <div className="flex items-baseline justify-between">
        <span className="text-lg font-semibold tabular-nums">{inr(viz.used)}</span>
        <span className="text-[12px] text-muted-foreground">of {inr(viz.limit)} limit</span>
      </div>
      <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width]"
          style={{ width: `${Math.max(pct, 1)}%` }}
          title={`${pct.toFixed(0)}% used`}
        />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
        <span>{pct.toFixed(0)}% used</span>
        {viz.note && <span>{viz.note}</span>}
      </div>
    </CardShell>
  );
}

// ─── regime_compare: old vs new tax liability ─────────────────────────────────

function RegimeCompareCard({ viz }: { viz: Extract<VizPayload, { kind: "regime_compare" }> }) {
  const max = Math.max(viz.oldTax, viz.newTax, 1);
  const savings = Math.abs(viz.oldTax - viz.newTax);
  const rows = [
    { label: "Old regime", value: viz.oldTax, slot: 1, rec: viz.recommended === "old" },
    { label: "New regime", value: viz.newTax, slot: 2, rec: viz.recommended === "new" },
  ];
  return (
    <CardShell title={viz.title}>
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.label}>
            <div className="mb-1 flex items-center justify-between text-[12px]">
              <span className="flex items-center gap-1.5">
                <span className="text-muted-foreground">{r.label}</span>
                {r.rec && (
                  <span className="rounded-full bg-primary/10 px-1.5 py-px text-[10px] font-semibold text-primary">
                    Recommended
                  </span>
                )}
              </span>
              <span className="font-medium tabular-nums">{inr(r.value)}/yr</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max((r.value / max) * 100, 1)}%`,
                  background: `var(--viz-${r.slot})`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2.5 text-[11px] text-muted-foreground">
        Difference: {inr(savings)}/yr in favour of the {viz.recommended} regime
      </p>
    </CardShell>
  );
}

// ─── dispatcher ───────────────────────────────────────────────────────────────

export function VizCard({ viz }: { viz: VizPayload }) {
  switch (viz.kind) {
    case "allocation":
      return <AllocationCard viz={viz} />;
    case "income_expense":
      return <IncomeExpenseCard viz={viz} />;
    case "trend":
      return <TrendCard viz={viz} />;
    case "limit_gauge":
      return <LimitGaugeCard viz={viz} />;
    case "regime_compare":
      return <RegimeCompareCard viz={viz} />;
    default:
      return null;
  }
}
