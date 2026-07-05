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

interface NetWorthDataPoint {
  month: string;
  label: string;
  value: number;
}

interface NetWorthChartProps {
  data: NetWorthDataPoint[];
}

type TimeFilter = "1M" | "3M" | "6M" | "YTD" | "ALL";

function formatYAxis(value: number) {
  return `₹${(value / 100000).toFixed(0)}L`;
}

export function NetWorthChart({ data }: NetWorthChartProps) {
  const [filter, setFilter] = useState<TimeFilter>("ALL");

  const now = new Date();
  const currentYear = now.getFullYear();
  const ytdStart = `${currentYear}-01`;

  const slices: Record<TimeFilter, NetWorthDataPoint[]> = {
    "1M": data.slice(-2),
    "3M": data.slice(-3),
    "6M": data.slice(-6),
    YTD: data.filter((d) => d.month >= ytdStart),
    ALL: data,
  };

  const filtered = (slices[filter].length > 1 ? slices[filter] : data);
  const first = filtered[0]?.value ?? 0;
  const last = filtered[filtered.length - 1]?.value ?? 0;
  const change = last - first;
  const pct = first > 0 ? ((change / first) * 100).toFixed(1) : "0.0";
  const filterLabel = `${filtered[0]?.label ?? ""} – ${filtered[filtered.length - 1]?.label ?? ""}`;

  return (
    <div>
      <span className="sr-only">
        Net worth trend {filterLabel}: ₹{first.toLocaleString("en-IN")} to ₹{last.toLocaleString("en-IN")}, {change >= 0 ? "up" : "down"} {Math.abs(Number(pct))}%.
      </span>
      <ResponsiveContainer width="100%" height={168}>
        <AreaChart data={filtered} margin={{ top: 4, right: 0, left: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="nwGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FE4800" stopOpacity={0.12} />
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
          />
          <YAxis
            orientation="right"
            tickFormatter={formatYAxis}
            tick={{ fontSize: 11, fill: "oklch(0.556 0 0)", fontFamily: "var(--font-jakarta)" }}
            axisLine={false}
            tickLine={false}
            width={44}
          />
          <Tooltip
            formatter={(value) => [`₹${Number(value).toLocaleString("en-IN")}`, "Net Worth"]}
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
            fill="url(#nwGrad)"
            dot={false}
            activeDot={{ r: 4, fill: "#FE4800", strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>

      <div className="flex justify-center gap-0.5 px-5 pb-4 pt-1">
        {(["1M", "3M", "6M", "YTD", "ALL"] as TimeFilter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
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
