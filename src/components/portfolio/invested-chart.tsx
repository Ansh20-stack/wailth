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
import type { InvestedPoint } from "@/lib/portfolio";

type TimeFilter = "3M" | "6M" | "YTD" | "ALL";

const FILTERS: TimeFilter[] = ["3M", "6M", "YTD", "ALL"];

function formatYAxis(value: number) {
  return `₹${(value / 100000).toFixed(1)}L`;
}

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

/**
 * Cumulative capital put into investments, month by month.
 *
 * This is contributions, NOT market value — the AA feed carries no historical
 * prices, so a value-over-time line would be invented. Every label says
 * "invested" for that reason; don't relabel it without a price source.
 */
export function InvestedChart({
  data,
  height = 196,
}: {
  data: InvestedPoint[];
  height?: number;
}) {
  const [filter, setFilter] = useState<TimeFilter>("ALL");

  const ytdStart = `${new Date().getFullYear()}-01`;
  const slices: Record<TimeFilter, InvestedPoint[]> = {
    "3M": data.slice(-3),
    "6M": data.slice(-6),
    YTD: data.filter((d) => d.month >= ytdStart),
    ALL: data,
  };

  if (data.length === 0) {
    return (
      <div className="px-5 py-12 text-center">
        <p className="text-[13px] font-medium text-foreground">No contributions in this window</p>
        <p className="mx-auto mt-1 max-w-[40ch] text-[12px] leading-relaxed text-muted-foreground">
          This account was funded before the statement history begins, so there is
          nothing to plot.
        </p>
      </div>
    );
  }

  const filtered = slices[filter].length > 1 ? slices[filter] : data;
  const first = filtered[0]?.value ?? 0;
  const last = filtered[filtered.length - 1]?.value ?? 0;
  const added = last - first;
  const range = `${filtered[0]?.label ?? ""} – ${filtered[filtered.length - 1]?.label ?? ""}`;

  return (
    <div>
      <p className="sr-only">
        Cumulative amount invested, {range}: ₹{fmt(first)} rising to ₹{fmt(last)},
        an increase of ₹{fmt(added)}.
      </p>

      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={filtered} margin={{ top: 8, right: 0, left: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="investedGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FE4800" stopOpacity={0.14} />
              <stop offset="100%" stopColor="#FE4800" stopOpacity={0} />
            </linearGradient>
          </defs>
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
              formatter={(value) => [`₹${fmt(Number(value))}`, "Invested to date"]}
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
            dataKey="value"
            stroke="#FE4800"
            strokeWidth={2}
            fill="url(#investedGrad)"
            dot={false}
            activeDot={{ r: 4, fill: "#FE4800", strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>

      <div className="flex justify-center gap-0.5 px-5 pb-4 pt-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`rounded-md px-3 py-1 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
              filter === f
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {f}
          </button>
        ))}
      </div>
    </div>
  );
}
