"use client";

import { useState } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";

export const DONUT_COLORS: Record<string, string> = {
  Housing:       "#38bdf8",
  Food:          "#fb923c",
  Groceries:     "#4ade80",
  Shopping:      "#a78bfa",
  Transport:     "#fbbf24",
  Entertainment: "#f472b6",
  Subscriptions: "#818cf8",
  Health:        "#f87171",
  Utilities:     "#34d399",
  Other:         "#94a3b8",
};

export interface DonutCategory {
  category: string;
  total: number;
  percentage: number;
}

interface Props {
  categories: DonutCategory[];
  totalExpenses: number;
  budget: number;
}

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function fmtShort(n: number) {
  if (n >= 100000) return `${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `${(n / 1000).toFixed(0)}K`;
  return fmt(n);
}

function CustomTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0];
  return (
    <div style={{
      background: "#fff",
      border: "1px solid oklch(0.922 0 0)",
      borderRadius: 8,
      padding: "6px 10px",
      fontSize: 12,
    }}>
      <p style={{ fontWeight: 600 }}>{d.name}</p>
      <p style={{ color: "oklch(0.556 0 0)", marginTop: 2 }}>₹{fmt(d.value)}</p>
    </div>
  );
}

export function CategoryDonutChart({ categories, totalExpenses, budget }: Props) {
  const [tab, setTab] = useState<"expenses" | "budget">("expenses");

  const data = categories.map((c) => ({
    name: c.category,
    value: c.total,
    pct: tab === "expenses"
      ? c.percentage
      : budget > 0 ? Math.round((c.total / budget) * 100) : 0,
    color: DONUT_COLORS[c.category] ?? DONUT_COLORS.Other,
  }));

  return (
    <div>
      {/* Tabs */}
      <div className="flex border-b border-border">
        {(["expenses", "budget"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2 text-[12px] font-medium capitalize transition-colors ${
              tab === t
                ? "border-b-2 border-foreground text-foreground -mb-px"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {/* Donut */}
      <div className="relative mt-1" style={{ height: 172 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={72}
              dataKey="value"
              strokeWidth={2}
              stroke="#fff"
              paddingAngle={2}
            >
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip content={<CustomTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        {/* Center label */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="font-jakarta text-[20px] font-bold leading-none tracking-tight">
            ₹{fmtShort(totalExpenses)}
          </p>
          <p className="mt-0.5 text-[10px] text-muted-foreground">Spent this month</p>
        </div>
      </div>

      {/* Category list */}
      <div className="space-y-2.5 mt-1">
        {data.slice(0, 5).map((cat) => (
          <div key={cat.name} className="flex items-center justify-between">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: cat.color }}
              />
              <div className="min-w-0">
                <p className="truncate text-[12px] font-medium text-foreground">{cat.name}</p>
                <p className="text-[10px] text-muted-foreground">{cat.pct}% of {tab}</p>
              </div>
            </div>
            <span className="ml-2 shrink-0 tabular-nums text-[12px] font-medium">
              ₹{fmt(cat.value)}
            </span>
          </div>
        ))}
      </div>

      <button className="mt-4 w-full rounded-lg border border-border py-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
        See all categories
      </button>
    </div>
  );
}
