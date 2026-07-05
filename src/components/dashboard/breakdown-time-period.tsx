"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Check } from "lucide-react";
import { BreakdownBarChart, type MonthlyPoint } from "./breakdown-bar-chart";

const PERIODS = ["Weekly", "Monthly", "Quarterly", "Yearly"] as const;
type Period = (typeof PERIODS)[number];

const WINDOW: Record<Period, number> = {
  Weekly:    8,
  Monthly:   8,
  Quarterly: 5,
  Yearly:    4,
};

// ─── Derivations ─────────────────────────────────────────────────────────────

function toQuarterly(data: MonthlyPoint[]): MonthlyPoint[] {
  const map = new Map<string, MonthlyPoint>();
  for (const d of data) {
    const [y, m] = d.month.split("-").map(Number);
    const q = Math.ceil(m / 3);
    const key = `${y}-Q${q}`;
    const QMONTHS = ["Jan-Mar", "Apr-Jun", "Jul-Sep", "Oct-Dec"];
    if (!map.has(key)) map.set(key, { month: key, label: `${QMONTHS[q - 1]} '${String(y).slice(2)}`, income: 0, expenses: 0 });
    const e = map.get(key)!;
    e.income += d.income;
    e.expenses += d.expenses;
  }
  return [...map.values()];
}

function toYearly(data: MonthlyPoint[]): MonthlyPoint[] {
  const map = new Map<string, MonthlyPoint>();
  for (const d of data) {
    const y = d.month.slice(0, 4);
    if (!map.has(y)) map.set(y, { month: y, label: y, income: 0, expenses: 0 });
    const e = map.get(y)!;
    e.income += d.income;
    e.expenses += d.expenses;
  }
  return [...map.values()];
}

function toWeekly(data: MonthlyPoint[]): MonthlyPoint[] {
  return data.flatMap((d) => {
    const [y, m] = d.month.split("-").map(Number);
    const mon = new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short" });
    const lastDay = new Date(y, m, 0).getDate();
    const starts = [1, 8, 15, 22];
    const ends   = [7, 14, 21, lastDay];
    return [1, 2, 3, 4].map((w) => ({
      month: `${d.month}-W${w}`,
      label: `${starts[w - 1]} ${mon}-${ends[w - 1]} ${mon}`,
      income:   Math.round(d.income / 4),
      expenses: Math.round(d.expenses / 4),
    }));
  });
}

function currentPeriodKey(period: Period, currentMonth: string): string {
  if (period === "Monthly") return currentMonth;
  if (period === "Weekly") {
    const [y, m] = currentMonth.split("-").map(Number);
    return `${y}-${String(m).padStart(2, "0")}-W4`;
  }
  if (period === "Quarterly") {
    const [y, m] = currentMonth.split("-").map(Number);
    return `${y}-Q${Math.ceil(m / 3)}`;
  }
  return currentMonth.slice(0, 4);
}

function periodLabel(month: string): string {
  if (/^\d{4}$/.test(month)) return month;
  if (/^\d{4}-Q\d$/.test(month)) {
    const [y, q] = month.split("-");
    return `${q} ${y}`;
  }
  if (/^\d{4}-\d{2}-W\d$/.test(month)) {
    const [y, m, w] = month.split("-");
    const wNum = Number(w.replace("W", ""));
    const mon = new Date(+y, +m - 1, 1).toLocaleDateString("en-IN", { month: "short" });
    const lastDay = new Date(+y, +m, 0).getDate();
    const starts = [1, 8, 15, 22];
    const ends   = [7, 14, 21, lastDay];
    return `${starts[wNum - 1]} ${mon} - ${ends[wNum - 1]} ${mon}`;
  }
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long" });
}

function fmt(n: number) {
  return Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

// ─── Inline hover card (no portal, no cursor tracking) ───────────────────────

function HoverCard({ data }: { data: MonthlyPoint }) {
  const net = data.income - data.expenses;
  return (
    <div
      style={{
        background: "oklch(0.145 0 0)",
        borderRadius: 12,
        padding: "10px 14px",
        width: 216,
        boxShadow: "0 8px 24px rgba(0,0,0,0.22)",
        pointerEvents: "none",
      }}
    >
      <p style={{ color: "#fff", fontWeight: 700, fontSize: 13, marginBottom: 8 }}>
        {periodLabel(data.month)}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <Row dot="#FE4800" label="Income"   value={`₹${fmt(data.income)}`}   valueColor="#FE4800" />
        <Row dot="#FF9A73" label="Expenses" value={`−₹${fmt(data.expenses)}`} valueColor="rgba(255,255,255,0.7)" />
        <div style={{ height: 1, background: "rgba(255,255,255,0.1)", margin: "1px 0" }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 11, color: "rgba(255,255,255,0.6)" }}>Net Cash Flow</span>
          <span style={{ fontSize: 11, fontWeight: 600, color: "#fff" }}>
            {net < 0 ? "−" : ""}₹{fmt(net)} ›
          </span>
        </div>
      </div>
    </div>
  );
}

function Row({ dot, label, value, valueColor }: { dot: string; label: string; value: string; valueColor: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "rgba(255,255,255,0.6)" }}>
        <span style={{ width: 7, height: 7, borderRadius: "50%", background: dot, flexShrink: 0 }} />
        {label}
      </span>
      <span style={{ fontSize: 11, fontWeight: 500, color: valueColor }}>{value}</span>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface Props {
  data: MonthlyPoint[];
  currentMonth: string;
}

export function BreakdownTimePeriod({ data, currentMonth }: Props) {
  const [period, setPeriod]   = useState<Period>("Monthly");
  const [open, setOpen]       = useState(false);
  const [offset, setOffset]   = useState(0);
  const [hovered, setHovered] = useState<{ data: MonthlyPoint; x: number } | null>(null);
  const dropRef    = useRef<HTMLDivElement>(null);
  const chartWrap  = useRef<HTMLDivElement>(null);

  const firstNonZero = data.findIndex((d) => d.income > 0 || d.expenses > 0);
  const trimmed = firstNonZero > 0 ? data.slice(firstNonZero) : data;

  const derived: MonthlyPoint[] =
    period === "Quarterly" ? toQuarterly(trimmed) :
    period === "Yearly"    ? toYearly(trimmed)    :
    period === "Weekly"    ? toWeekly(trimmed)    :
    trimmed;

  const win = WINDOW[period];
  const max = Math.max(0, derived.length - win);
  const canLeft  = offset < max;
  const canRight = offset > 0;

  const handlePeriod = (p: Period) => { setPeriod(p); setOffset(0); setOpen(false); };

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const slice = derived.slice(
    Math.max(0, derived.length - win - offset),
    derived.length - offset || undefined
  );

  const curKey = currentPeriodKey(period, currentMonth);

  return (
    <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 pt-5 pb-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
          Time Period
        </p>
        <div className="flex items-center gap-2">
          <div ref={dropRef} className="relative">
            <button
              onClick={() => setOpen((v) => !v)}
              className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-muted transition-colors"
            >
              {period}
              <ChevronDown
                className="size-3.5 text-muted-foreground transition-transform duration-150"
                style={{ transform: open ? "rotate(180deg)" : "none" }}
              />
            </button>
            {open && (
              <div className="absolute right-0 top-full z-50 mt-1.5 w-36 overflow-hidden rounded-xl border border-border bg-white shadow-lg">
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    onClick={() => handlePeriod(p)}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13px] font-medium transition-colors hover:bg-muted/60"
                    style={{ color: p === period ? "oklch(0.145 0 0)" : "oklch(0.45 0 0)" }}
                  >
                    {p}
                    {p === period && <Check className="size-3.5 text-foreground" />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center">
            <button
              onClick={() => canLeft && setOffset((o) => Math.min(max, o + 1))}
              disabled={!canLeft}
              className="flex size-7 items-center justify-center rounded-lg hover:bg-muted transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="size-4 text-muted-foreground" />
            </button>
            <button
              onClick={() => canRight && setOffset((o) => Math.max(0, o - 1))}
              disabled={!canRight}
              className="flex size-7 items-center justify-center rounded-lg hover:bg-muted transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronRight className="size-4 text-muted-foreground" />
            </button>
          </div>
        </div>
      </div>

      {/* Chart with hover card tracking the active bar column */}
      <div ref={chartWrap} className="relative px-3 pb-4">
        {hovered && (() => {
          const wrapWidth = chartWrap.current?.clientWidth ?? 600;
          const tooltipW  = 216;
          const left = Math.max(4, Math.min(hovered.x - tooltipW / 2, wrapWidth - tooltipW - 4));
          return (
            <div className="absolute z-20 pointer-events-none" style={{ top: -28, left }}>
              <HoverCard data={hovered.data} />
            </div>
          );
        })()}
        <BreakdownBarChart
          data={slice}
          currentMonth={curKey}
onHover={(data, x) => {
            if (data) setHovered({ data, x: x ?? 0 });
            else setHovered(null);
          }}
        />
      </div>
    </div>
  );
}
