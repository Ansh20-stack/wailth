"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BenchmarkComparison, BenchmarkKey } from "@/lib/benchmark";

const PORTFOLIO_COLOR = "#FE4800";
const INDEX_COLOR = "#2F2A26";

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function formatYAxis(value: number) {
  return `₹${(value / 100000).toFixed(1)}L`;
}

function Pct({ value, color }: { value: number; color: string }) {
  return (
    <span
      className="font-jakarta text-[26px] font-bold leading-none tracking-tight tabular-nums"
      style={{ color }}
    >
      {value >= 0 ? "+" : "−"}
      {Math.abs(value).toFixed(2)}%
    </span>
  );
}

/**
 * Portfolio vs index on matched cash flows.
 *
 * The index line is what the user's OWN contribution schedule would be worth in
 * the index — not the index's own price move. The portfolio side has exactly one
 * known point, today's AA-reported value, because the feed has no historical
 * prices; it is drawn as a single marker rather than a fabricated line.
 */
export function BenchmarkChart({
  comparisons,
}: {
  comparisons: Partial<Record<BenchmarkKey, BenchmarkComparison | null>>;
}) {
  const available = (Object.keys(comparisons) as BenchmarkKey[]).filter(
    (k) => comparisons[k],
  );
  const [key, setKey] = useState<BenchmarkKey>(available[0] ?? "nifty");
  const [open, setOpen] = useState(false);

  const c = comparisons[key];

  if (!c) {
    return (
      <div className="px-5 py-10 text-center">
        <p className="text-[13px] font-medium text-foreground">
          Index data unavailable
        </p>
        <p className="mx-auto mt-1 max-w-[42ch] text-[12px] leading-relaxed text-muted-foreground">
          We couldn&apos;t reach the market feed, so there is nothing to compare
          against. Nothing is estimated in its place.
        </p>
      </div>
    );
  }

  const last = c.series[c.series.length - 1];
  const ahead = c.spreadPct >= 0;

  return (
    <div>
      {/* Legend + the two headline returns */}
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-4">
        <div className="flex gap-8">
          <div>
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
              <span
                aria-hidden
                className="size-2.5 rounded-full"
                style={{ backgroundColor: PORTFOLIO_COLOR }}
              />
              Your portfolio
            </p>
            <p className="mt-1.5">
              <Pct value={c.actualPct} color={PORTFOLIO_COLOR} />
            </p>
          </div>

          <div>
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
              <span
                aria-hidden
                className="size-2.5 rounded-full"
                style={{ backgroundColor: INDEX_COLOR }}
              />
              {c.indexName}
            </p>
            <p className="mt-1.5">
              <Pct value={c.benchmarkPct} color={INDEX_COLOR} />
            </p>
          </div>
        </div>

        {/* Index picker */}
        {available.length > 1 && (
          <div className="relative">
            <button
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-haspopup="listbox"
              className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span
                aria-hidden
                className="size-2 rounded-full"
                style={{ backgroundColor: INDEX_COLOR }}
              />
              {c.indexName}
              <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
            </button>

            {open && (
              <ul
                role="listbox"
                className="absolute right-0 z-30 mt-1 min-w-[140px] overflow-hidden rounded-xl border border-border bg-white py-1 shadow-lg"
              >
                {available.map((k) => (
                  <li key={k}>
                    <button
                      role="option"
                      aria-selected={k === key}
                      onClick={() => {
                        setKey(k);
                        setOpen(false);
                      }}
                      className={`w-full px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-muted focus-visible:outline-none focus-visible:bg-muted ${
                        k === key ? "font-medium text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {comparisons[k]?.indexName}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <p className="mt-3 max-w-[74ch] px-5 text-[12px] leading-relaxed text-muted-foreground">
        Your {c.indexName} figure is <strong className="font-medium text-foreground">your own
        contribution schedule</strong> replayed into the index — every rupee buying index
        units on the date you actually invested it, valued at the {c.asOfLabel} close. Same
        money, same dates, so the two returns are comparable.
      </p>

      <p className="sr-only">
        Portfolio return {c.actualPct.toFixed(2)} percent versus {c.indexName}{" "}
        {c.benchmarkPct.toFixed(2)} percent on ₹{fmt(c.invested)} of contributions.
        Your portfolio is {ahead ? "ahead of" : "behind"} the index by{" "}
        {Math.abs(c.spreadPct).toFixed(2)} percentage points.
      </p>

      <div className="mt-4">
        <ResponsiveContainer width="100%" height={210}>
          <LineChart data={c.series} margin={{ top: 8, right: 0, left: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.922 0 0)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: "oklch(0.556 0 0)", fontFamily: "var(--font-jakarta)" }}
              axisLine={false}
              tickLine={false}
              dy={6}
              minTickGap={12}
            />
            <YAxis
              orientation="right"
              tickFormatter={formatYAxis}
              tick={{ fontSize: 11, fill: "oklch(0.556 0 0)", fontFamily: "var(--font-jakarta)" }}
              axisLine={false}
              tickLine={false}
              width={48}
            />
            <Tooltip
              formatter={(value, name) => [`₹${fmt(Number(value))}`, name]}
              labelStyle={{ fontSize: 12, fontWeight: 500 }}
              contentStyle={{
                border: "1px solid oklch(0.922 0 0)",
                borderRadius: 8,
                fontSize: 12,
                boxShadow: "0 2px 8px rgba(0,0,0,0.07)",
                fontFamily: "var(--font-jakarta)",
              }}
            />
            <Line
              type="monotone"
              dataKey="invested"
              name="You put in"
              stroke="oklch(0.72 0 0)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="benchmark"
              name={`Same money in ${c.indexName}`}
              stroke={INDEX_COLOR}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: INDEX_COLOR, strokeWidth: 0 }}
            />
            {/* The portfolio has exactly one known value — today's. */}
            <ReferenceDot
              x={last?.label}
              y={c.actualValue}
              r={5}
              fill={PORTFOLIO_COLOR}
              stroke="white"
              strokeWidth={2}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="px-5 pb-5">
        <div className="rounded-xl bg-muted px-4 py-3">
          <p className="text-[12px] leading-relaxed text-foreground">
            On ₹{fmt(c.invested)} invested, your portfolio is worth{" "}
            <strong className="font-semibold">₹{fmt(c.actualValue)}</strong> against{" "}
            <strong className="font-semibold">₹{fmt(c.benchmarkValue)}</strong> in{" "}
            {c.indexName} — {ahead ? "ahead by" : "behind by"}{" "}
            <strong className="font-semibold">
              {Math.abs(c.spreadPct).toFixed(2)} points
            </strong>
            .
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
            The index is a price index, so it excludes its dividends. Your ₹
            {fmt(c.invested)} covers stocks and funds only — EPF and deposits aren&apos;t
            market-linked and sit outside this comparison.
          </p>
        </div>
      </div>
    </div>
  );
}
