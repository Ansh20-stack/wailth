"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PricePoint } from "@/lib/quotes";

type Range = "1W" | "1M" | "3M" | "6M" | "YTD" | "1Y";

const RANGES: Range[] = ["1W", "1M", "3M", "6M", "YTD", "1Y"];

const DAYS: Record<Exclude<Range, "YTD" | "1Y">, number> = {
  "1W": 7,
  "1M": 31,
  "3M": 92,
  "6M": 183,
};

function money(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function PriceChart({
  history,
  height = 168,
}: {
  history: PricePoint[];
  height?: number;
}) {
  const [range, setRange] = useState<Range>("1M");

  // Anchor the window to the latest close in the series, not the wall clock:
  // pure across renders, and it doesn't shrink over a weekend or a holiday.
  const latest = history[history.length - 1]?.t ?? 0;
  const ytdStart = new Date(new Date(latest).getFullYear(), 0, 1).getTime();

  const cut =
    range === "1Y"
      ? 0
      : range === "YTD"
        ? ytdStart
        : latest - DAYS[range] * 86_400_000;

  let points = history.filter((p) => p.t >= cut);
  // Very short windows on an illiquid fund can come back with a single point.
  if (points.length < 2) points = history.slice(-2);

  const data = points.map((p) => ({
    t: p.t,
    c: p.c,
    label: new Date(p.t).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    }),
  }));

  const first = data[0]?.c ?? 0;
  const last = data[data.length - 1]?.c ?? 0;
  const up = last >= first;
  const pct = first > 0 ? ((last - first) / first) * 100 : 0;
  const stroke = up ? "#047857" : "#e11d48";

  const lo = Math.min(...data.map((d) => d.c));
  const hi = Math.max(...data.map((d) => d.c));
  const pad = (hi - lo) * 0.08 || hi * 0.02;

  return (
    <div>
      <p className="sr-only">
        Price over {range}: ₹{money(first)} to ₹{money(last)}, {up ? "up" : "down"}{" "}
        {Math.abs(pct).toFixed(2)} percent.
      </p>

      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data} margin={{ top: 6, right: 0, left: 8, bottom: 0 }}>
          <defs>
            <linearGradient id={`priceGrad-${up ? "up" : "down"}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity={0.14} />
              <stop offset="100%" stopColor={stroke} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.922 0 0)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: "oklch(0.556 0 0)", fontFamily: "var(--font-jakarta)" }}
            axisLine={false}
            tickLine={false}
            dy={6}
            minTickGap={28}
          />
          <YAxis
            orientation="right"
            domain={[lo - pad, hi + pad]}
            tickFormatter={(v) => `₹${Math.round(Number(v)).toLocaleString("en-IN")}`}
            tick={{ fontSize: 10, fill: "oklch(0.556 0 0)", fontFamily: "var(--font-jakarta)" }}
            axisLine={false}
            tickLine={false}
            width={54}
          />
          <Tooltip
            formatter={(v) => [`₹${money(Number(v))}`, "Close"]}
            labelStyle={{ fontSize: 12, fontWeight: 500 }}
            contentStyle={{
              border: "1px solid oklch(0.922 0 0)",
              borderRadius: 8,
              fontSize: 12,
              boxShadow: "0 2px 8px rgba(0,0,0,0.07)",
              fontFamily: "var(--font-jakarta)",
            }}
          />
          <Area
            type="monotone"
            dataKey="c"
            stroke={stroke}
            strokeWidth={1.75}
            fill={`url(#priceGrad-${up ? "up" : "down"})`}
            dot={false}
            activeDot={{ r: 3.5, fill: stroke, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>

      <div className="mt-1 flex justify-center gap-0.5">
        {RANGES.map((r) => (
          <button
            key={r}
            onClick={() => setRange(r)}
            aria-pressed={range === r}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
              range === r
                ? "border border-border bg-white shadow-sm text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {r}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 52-week low → high with today's price marked along it. */
export function RangeMeter({
  low,
  high,
  current,
}: {
  low: number;
  high: number;
  current: number;
}) {
  const span = high - low;
  const pos = span > 0 ? Math.min(100, Math.max(0, ((current - low) / span) * 100)) : 50;

  return (
    <div className="rounded-xl border border-border px-4 py-3">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-[11px] text-muted-foreground">1 yr. low</p>
          <p className="font-jakarta text-[13px] font-semibold tabular-nums text-foreground">
            <span className="font-sans">₹</span>
            {money(low)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-muted-foreground">1 yr. high</p>
          <p className="font-jakarta text-[13px] font-semibold tabular-nums text-foreground">
            <span className="font-sans">₹</span>
            {money(high)}
          </p>
        </div>
      </div>

      <div
        className="relative mt-3 h-1.5 rounded-full bg-muted"
        role="img"
        aria-label={`Today ₹${money(current)}, between a 52-week low of ₹${money(low)} and high of ₹${money(high)}.`}
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-foreground/25"
          style={{ width: `${pos}%` }}
        />
        <div
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-foreground shadow"
          style={{ left: `${pos}%` }}
        />
      </div>

      <p className="mt-2 text-right text-[11px] text-muted-foreground">
        Today{" "}
        <span className="font-medium tabular-nums text-foreground">
          <span className="font-sans">₹</span>
          {money(current)}
        </span>
      </p>
    </div>
  );
}
