"use client";

import { useState } from "react";
import { CategoryDetailSheet } from "./category-detail-sheet";
import type { TransactionRow } from "@/lib/financial-data";

interface MonthlyPoint {
  month: string;
  label: string;
  income: number;
  expenses: number;
}

interface Props {
  summary: { totalIncome: number; totalExpenses: number; net: number };
  monthlyHistory: MonthlyPoint[];
  transactions: TransactionRow[];
  currentMonth: string;
}

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

export function CashFlowCard({ summary, monthlyHistory, transactions, currentMonth }: Props) {
  const [sheetMode, setSheetMode] = useState<"income" | "expenses" | null>(null);
  const cashFlowMax = Math.max(summary.totalIncome, summary.totalExpenses);

  return (
    <>
      <div className="rounded-2xl border border-border bg-card shadow-sm px-5 pt-5 pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
          Cash Flow
        </p>

        {/* Progress bars — clickable */}
        <div className="mt-4 space-y-2.5">
          {[
            { mode: "income" as const,   color: "#FE4800", value: summary.totalIncome },
            { mode: "expenses" as const, color: "#FF9A73", value: summary.totalExpenses },
          ].map(({ mode, color, value }) => {
            const w = cashFlowMax > 0 ? Math.min(100, Math.round((value / cashFlowMax) * 100)) : 0;
            return (
              <button
                key={mode}
                onClick={() => setSheetMode(mode)}
                className="block w-full text-left focus-visible:outline-none"
                aria-label={`View ${mode} details`}
              >
                <div
                  className="h-[11px] rounded-full hover:opacity-75 active:opacity-60 transition-opacity"
                  style={{ width: `${w}%`, background: color }}
                />
              </button>
            );
          })}
        </div>

        {/* Labels — clickable rows */}
        <div className="mt-4 space-y-0.5">
          <button
            onClick={() => setSheetMode("income")}
            className="flex w-full items-center justify-between -mx-1.5 px-1.5 py-1 rounded-lg hover:bg-muted/50 active:bg-muted transition-colors"
          >
            <span className="flex items-center gap-2 text-[12px] text-foreground">
              <span className="size-2.5 shrink-0 rounded-full bg-[#FE4800]" />
              Income
            </span>
            <span className="tabular-nums text-[12px] font-medium text-foreground">
              ₹{fmt(summary.totalIncome)}
            </span>
          </button>

          <button
            onClick={() => setSheetMode("expenses")}
            className="flex w-full items-center justify-between -mx-1.5 px-1.5 py-1 rounded-lg hover:bg-muted/50 active:bg-muted transition-colors"
          >
            <span className="flex items-center gap-2 text-[12px] text-foreground">
              <span className="size-2.5 shrink-0 rounded-full bg-[#FF9A73]" />
              Expenses
            </span>
            <span className="tabular-nums text-[12px] font-medium text-foreground">
              −₹{fmt(summary.totalExpenses)}
            </span>
          </button>

          <div className="flex items-center justify-between pt-2.5 mt-1.5 border-t border-border/50">
            <span className="text-[12px] font-semibold text-foreground">Net Cash Flow</span>
            <span className="tabular-nums text-[12px] font-semibold text-foreground">
              {summary.net >= 0 ? "" : "−"}₹{fmt(Math.abs(summary.net))}
            </span>
          </div>
        </div>
      </div>

      <CategoryDetailSheet
        open={sheetMode !== null}
        mode={sheetMode ?? "income"}
        monthlyHistory={monthlyHistory}
        transactions={transactions}
        currentMonth={currentMonth}
        onClose={() => setSheetMode(null)}
      />
    </>
  );
}
