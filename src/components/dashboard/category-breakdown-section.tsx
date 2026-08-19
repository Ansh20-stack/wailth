"use client";

import { useState } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { DONUT_COLORS } from "./category-donut-chart";

type SubTab = "Expenses" | "Budget" | "Income";

interface Category {
  category: string;
  total: number;
  percentage: number;
}

interface IncomeSource {
  merchant: string;
  amount: number;
}

interface Props {
  categories: Category[];
  prevCategories: Category[];
  totalExpenses: number;
  totalIncome: number;
  budget: number;
  incomeSources: IncomeSource[];
}

const CATEGORY_ICONS: Record<string, string> = {
  Food: "🍔", Groceries: "🛒", Transport: "🚗", Housing: "🏠",
  Subscriptions: "📱", Utilities: "💡", Health: "💊", Shopping: "🛍️",
  Entertainment: "🎬", Investments: "📈", Insurance: "🛡️", EMI: "🏦",
  Cash: "💵", Income: "💰", Other: "📦",
};

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function fmtShort(n: number) {
  if (n >= 100000) return `${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `${(n / 1000).toFixed(0)}K`;
  return fmt(n);
}

function DonutTooltip({ active, payload }: { active?: boolean; payload?: { name: string; value: number }[] }) {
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

function ColHeader({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-medium text-muted-foreground">{children}</p>
  );
}

export function CategoryBreakdownSection({
  categories,
  prevCategories,
  totalExpenses,
  totalIncome,
  budget,
  incomeSources,
}: Props) {
  const [tab, setTab] = useState<SubTab>("Expenses");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const prevMap = new Map(prevCategories.map((c) => [c.category, c.total]));

  const donutData = categories.map((c) => ({
    name: c.category,
    value: c.total,
    pct: c.percentage,
    color: DONUT_COLORS[c.category] ?? DONUT_COLORS.Other,
  }));

  const budgetPct = budget > 0 ? Math.round((totalExpenses / budget) * 100) : 0;
  const budgetDonutData = [
    { name: "Used", value: totalExpenses, color: "#FE4800" },
    { name: "Remaining", value: Math.max(0, budget - totalExpenses), color: "#f1f5f9" },
  ];

  return (
    <div>
      {/* Sub-tabs */}
      <div className="flex border-b border-border mt-3">
        {(["Expenses", "Budget", "Income"] as SubTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`relative px-5 pb-3 pt-1 text-[13px] font-medium transition-colors focus-visible:outline-none ${
              tab === t ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t}
            {tab === t && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-foreground rounded-t-full" />
            )}
          </button>
        ))}
      </div>

      {tab === "Income" ? (
        <div>
          {/* Income donut */}
          <div className="relative" style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[{ name: "Income", value: totalIncome }]}
                  cx="50%"
                  cy="50%"
                  innerRadius={88}
                  outerRadius={116}
                  dataKey="value"
                  strokeWidth={0}
                >
                  <Cell fill="#22c55e" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <p className="font-jakarta text-[28px] font-bold leading-none tracking-tight text-emerald-600">
                ₹{fmtShort(totalIncome)}
              </p>
              <p className="mt-1 text-[12px] text-muted-foreground">Earned this month</p>
            </div>
          </div>
          {/* Income sources table */}
          <div className="border-t border-border/50">
            <div className="grid grid-cols-[1fr_auto] px-6 py-2">
              <ColHeader>Source</ColHeader>
              <ColHeader>Amount</ColHeader>
            </div>
            {incomeSources.map((src, i) => (
              <div
                key={i}
                className="grid grid-cols-[1fr_auto] items-center gap-3 border-t border-border/30 px-6 py-3 hover:bg-muted/30 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="size-8 shrink-0 rounded-full flex items-center justify-center text-[14px] bg-emerald-100">
                    💼
                  </div>
                  <p className="text-[13px] font-medium text-foreground">{src.merchant}</p>
                </div>
                <p className="tabular-nums text-[13px] font-semibold text-emerald-600">
                  +₹{fmt(src.amount)}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : tab === "Budget" ? (
        <div>
          {/* Budget donut */}
          <div className="relative" style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={budgetDonutData}
                  cx="50%"
                  cy="50%"
                  innerRadius={88}
                  outerRadius={116}
                  dataKey="value"
                  strokeWidth={0}
                  startAngle={90}
                  endAngle={-270}
                >
                  {budgetDonutData.map((d, i) => (
                    <Cell key={i} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip content={<DonutTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <p className="font-jakarta text-[28px] font-bold leading-none tracking-tight">
                {budgetPct}%
              </p>
              <p className="mt-1 text-[12px] text-muted-foreground">of ₹{fmtShort(budget)} budget</p>
            </div>
          </div>
          {/* Budget table */}
          <div className="border-t border-border/50">
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-6 px-6 py-2">
              <ColHeader>Category</ColHeader>
              <ColHeader>Amount</ColHeader>
              <ColHeader>% of budget</ColHeader>
            </div>
            {categories.map((cat) => {
              const color = DONUT_COLORS[cat.category] ?? DONUT_COLORS.Other;
              const budgetShare = budget > 0 ? Math.round((cat.total / budget) * 100) : 0;
              return (
                <div
                  key={cat.category}
                  className="grid grid-cols-[1fr_auto_auto] gap-x-6 items-center border-t border-border/30 px-6 py-3 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="size-8 shrink-0 rounded-full flex items-center justify-center text-[14px]"
                      style={{ background: color + "25" }}
                    >
                      {CATEGORY_ICONS[cat.category] ?? "📦"}
                    </div>
                    <p className="truncate text-[13px] font-medium text-foreground">{cat.category}</p>
                  </div>
                  <p className="tabular-nums text-[13px] font-semibold text-foreground text-right">
                    ₹{fmt(cat.total)}
                  </p>
                  <p className="tabular-nums text-[12px] text-muted-foreground text-right">
                    {budgetShare}%
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Expenses view */
        <div>
          {/* Donut */}
          <div className="relative" style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData}
                  cx="50%"
                  cy="50%"
                  innerRadius={88}
                  outerRadius={116}
                  dataKey="value"
                  strokeWidth={2}
                  stroke="#fff"
                  paddingAngle={2}
                  onMouseEnter={(_, i) => setActiveIndex(i)}
                  onMouseLeave={() => setActiveIndex(null)}
                >
                  {donutData.map((entry, i) => (
                    <Cell
                      key={i}
                      fill={entry.color}
                      fillOpacity={activeIndex === null || activeIndex === i ? 1 : 0.3}
                      style={{ transition: "opacity 150ms", cursor: "pointer" }}
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              {activeIndex !== null && donutData[activeIndex] ? (
                <>
                  <p className="max-w-[130px] truncate text-[12px] font-medium text-muted-foreground">
                    {donutData[activeIndex].name}
                  </p>
                  <p className="mt-0.5 font-jakarta text-[28px] font-bold leading-none tracking-tight">
                    ₹{fmtShort(donutData[activeIndex].value)}
                  </p>
                  <p className="mt-1 text-[12px] text-muted-foreground">{donutData[activeIndex].pct}%</p>
                </>
              ) : (
                <>
                  <p className="font-jakarta text-[28px] font-bold leading-none tracking-tight">
                    ₹{fmtShort(totalExpenses)}
                  </p>
                  <p className="mt-1 text-[12px] text-muted-foreground">Spent this month</p>
                </>
              )}
            </div>
          </div>

          {/* Category table */}
          <div className="border-t border-border/50">
            <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-6 px-6 py-2">
              <ColHeader>Category</ColHeader>
              <ColHeader>Amount Spent</ColHeader>
              <ColHeader>% of expenses</ColHeader>
              <ColHeader>Monthly change</ColHeader>
            </div>
            {categories.map((cat) => {
              const color = DONUT_COLORS[cat.category] ?? DONUT_COLORS.Other;
              const prevTotal = prevMap.get(cat.category) ?? 0;
              const delta = cat.total - prevTotal;
              const hasPrev = prevTotal > 0;
              const changePct = hasPrev
                ? Math.round((Math.abs(delta) / prevTotal) * 100)
                : null;

              return (
                <div
                  key={cat.category}
                  className="grid grid-cols-[1fr_auto_auto_auto] gap-x-6 items-center border-t border-border/30 px-6 py-3 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="size-8 shrink-0 rounded-full flex items-center justify-center text-[14px]"
                      style={{ background: color + "25" }}
                    >
                      {CATEGORY_ICONS[cat.category] ?? "📦"}
                    </div>
                    <p className="truncate text-[13px] font-medium text-foreground">{cat.category}</p>
                  </div>
                  <p className="tabular-nums text-[13px] font-semibold text-foreground text-right">
                    ₹{fmt(cat.total)}
                  </p>
                  <p className="tabular-nums text-[12px] text-muted-foreground text-right">
                    {cat.percentage}%
                  </p>
                  <div className="flex justify-end">
                    {changePct === null ? (
                      <span className="text-[12px] text-muted-foreground">—</span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                          delta > 0
                            ? "bg-rose-50 text-rose-600"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {changePct}%{" "}
                        <span>{delta > 0 ? "↗" : "↘"}</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
