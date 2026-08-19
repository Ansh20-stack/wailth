"use client";

import { useState, useEffect } from "react";
import { X, ChevronLeft, ChevronRight, ChevronDown, Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { TransactionRow } from "@/lib/financial-data";
import { CATEGORY_ICONS } from "@/lib/transaction-categories";

interface MonthlyPoint {
  month: string;
  label: string;
  income: number;
  expenses: number;
}

type Sort = "newest" | "oldest" | "highest" | "lowest";
type Mode = "income" | "expenses";

interface Props {
  open: boolean;
  mode: Mode;
  monthlyHistory: MonthlyPoint[];
  transactions: TransactionRow[];
  currentMonth: string;
  onClose: () => void;
}

const SORT_LABELS: Record<Sort, string> = {
  newest: "Newest",
  oldest: "Oldest",
  highest: "Highest",
  lowest: "Lowest",
};

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}
function fmtDate(d: Date) {
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

const WIN = 5;
const BAR_MAX_H = 140;
const BAR_MIN_H = 6;

export function CategoryDetailSheet({
  open, mode, monthlyHistory, transactions, currentMonth, onClose,
}: Props) {
  const [sort, setSort] = useState<Sort>("newest");
  const [sortOpen, setSortOpen] = useState(false);
  const [barOffset, setBarOffset] = useState(0);
  const [hoveredBar, setHoveredBar] = useState<string | null>(null);
  // "Piano" cascade — bars rise from the baseline in sequence when the sheet opens.
  const [grew, setGrew] = useState(false);

  const isIncome = mode === "income";
  const activeColor  = isIncome ? "#FE4800" : "#FF9A73";
  const inactiveColor = isIncome ? "#FFD4C2" : "#FFC9B3";
  const amountColor  = isIncome ? "#FE4800" : "#FF9A73";

  // Bar data
  const barData = monthlyHistory.map((p) => ({
    ...p,
    value: isIncome ? p.income : p.expenses,
  }));
  const curIdx    = barData.findIndex((p) => p.month === currentMonth);
  const maxOffset = Math.max(0, barData.length - WIN);

  // On open: reset sort, center current month in the bar window
  useEffect(() => {
    if (!open) return;
    setSort("newest");
    setSortOpen(false);
    setBarOffset(Math.max(0, Math.min(curIdx - 2, maxOffset)));
  }, [open, mode, curIdx, maxOffset]);

  // Replay the bar cascade whenever the sheet opens or the mode switches.
  useEffect(() => {
    if (!open) {
      setGrew(false);
      return;
    }
    setGrew(false);
    const id = setTimeout(() => setGrew(true), 220);
    return () => clearTimeout(id);
  }, [open, mode]);

  // ESC to close
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  // Body scroll lock — compensate for scrollbar width to prevent layout shift
  useEffect(() => {
    if (open) {
      const scrollbarW = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = "hidden";
      document.body.style.paddingRight = `${scrollbarW}px`;
    } else {
      document.body.style.overflow = "";
      document.body.style.paddingRight = "";
    }
    return () => {
      document.body.style.overflow = "";
      document.body.style.paddingRight = "";
    };
  }, [open]);

  const canLeft  = barOffset < maxOffset;
  const canRight = barOffset > 0;
  const visibleBars   = barData.slice(barOffset, barOffset + WIN);
  const maxBarValue   = Math.max(...visibleBars.map((b) => b.value), 1);

  // Transactions
  const filtered = transactions.filter((tx) =>
    isIncome ? tx.type === "income" : tx.type === "expense"
  );
  const sorted = [...filtered].sort((a, b) => {
    if (sort === "newest")  return new Date(b.date).getTime() - new Date(a.date).getTime();
    if (sort === "oldest")  return new Date(a.date).getTime() - new Date(b.date).getTime();
    if (sort === "highest") return b.amount - a.amount;
    return a.amount - b.amount;
  });

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-[200] bg-black/25 backdrop-blur-[2px]"
            onClick={onClose}
          />

          {/* Sheet */}
          <motion.div
            key="sheet"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="fixed right-0 top-0 bottom-0 z-[201] w-[400px] max-w-full bg-white shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-6 pb-2 shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Category Detail
              </span>
              <button
                onClick={onClose}
                className="flex size-7 items-center justify-center rounded-full hover:bg-muted transition-colors"
                aria-label="Close"
              >
                <X className="size-4 text-muted-foreground" />
              </button>
            </div>

            {/* Category hero */}
            <div className="flex flex-col items-center pt-5 pb-5 shrink-0">
              <div
                className="flex size-[52px] items-center justify-center rounded-full text-2xl mb-3"
                style={{ background: isIncome ? "#FFF1EC" : "oklch(0.93 0 0)" }}
              >
                {isIncome ? "💰" : "💸"}
              </div>
              <h2 className="text-[22px] font-semibold tracking-tight text-foreground">
                {isIncome ? "Income" : "Expenses"}
              </h2>
            </div>

            {/* Bar chart */}
            <div className="relative px-10 pb-2 shrink-0">
              {/* Left arrow */}
              <button
                onClick={() => canLeft && setBarOffset((o) => Math.min(maxOffset, o + 1))}
                disabled={!canLeft}
                className="absolute left-1 top-1/2 -translate-y-1/2 flex size-8 items-center justify-center rounded-full bg-white shadow-md border border-border/60 hover:bg-muted transition-colors disabled:opacity-20 disabled:cursor-not-allowed"
                style={{ top: "45%" }}
              >
                <ChevronLeft className="size-4 text-foreground" />
              </button>

              {/* Right arrow */}
              <button
                onClick={() => canRight && setBarOffset((o) => Math.max(0, o - 1))}
                disabled={!canRight}
                className="absolute right-1 top-1/2 -translate-y-1/2 flex size-8 items-center justify-center rounded-full bg-white shadow-md border border-border/60 hover:bg-muted transition-colors disabled:opacity-20 disabled:cursor-not-allowed"
                style={{ top: "45%" }}
              >
                <ChevronRight className="size-4 text-foreground" />
              </button>

              {/* Bars */}
              <div className="flex items-end justify-around gap-1.5" style={{ height: BAR_MAX_H + 28 }}>
                {visibleBars.map((bar, i) => {
                  const isActive  = bar.month === currentMonth;
                  const isHovered = hoveredBar === bar.month;
                  const lit = isActive || isHovered;
                  const barH = bar.value > 0
                    ? Math.max(BAR_MIN_H, Math.round((bar.value / maxBarValue) * BAR_MAX_H))
                    : BAR_MIN_H;
                  const showAmt = bar.value > 0 && barH >= 28;

                  return (
                    <div
                      key={bar.month}
                      className="flex flex-col items-center flex-1 gap-1 cursor-default"
                      onMouseEnter={() => !isActive && setHoveredBar(bar.month)}
                      onMouseLeave={() => setHoveredBar(null)}
                    >
                      <div
                        className="w-full rounded-t-md relative flex items-end justify-center overflow-hidden"
                        style={{
                          height: grew ? barH : 0,
                          background: lit ? activeColor : inactiveColor,
                          transition: `height 450ms cubic-bezier(0.22,1,0.36,1) ${i * 80}ms, background-color 150ms ease-out`,
                        }}
                      >
                        {showAmt && (
                          <span
                            className="pb-1.5 text-[9px] font-semibold leading-none px-0.5 text-center"
                            style={{ color: lit ? "#fff" : amountColor }}
                          >
                            ₹{fmt(bar.value)}
                          </span>
                        )}
                      </div>
                      {!showAmt && bar.value > 0 && (
                        <span className="text-[9px] font-medium" style={{ color: lit ? activeColor : amountColor }}>
                          ₹{fmt(bar.value)}
                        </span>
                      )}
                      {bar.value === 0 && <span className="text-[9px] text-muted-foreground/40">—</span>}
                      <span
                        className="text-[9px] font-medium leading-none"
                        style={{ color: lit ? "oklch(0.145 0 0)" : "oklch(0.56 0 0)" }}
                      >
                        {bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sort row */}
            <div className="flex items-center justify-end px-6 pt-3 pb-2 shrink-0 relative">
              <div className="relative">
                <button
                  onClick={() => setSortOpen((v) => !v)}
                  className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors select-none"
                >
                  Sort by
                  <span className="font-semibold text-foreground ml-1">{SORT_LABELS[sort]}</span>
                  <ChevronDown
                    className="size-3 ml-0.5 transition-transform duration-150"
                    style={{ transform: sortOpen ? "rotate(180deg)" : "none" }}
                  />
                </button>
                {sortOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-32 bg-white rounded-xl border border-border shadow-lg z-50 overflow-hidden">
                    {(Object.entries(SORT_LABELS) as [Sort, string][]).map(([key, label]) => (
                      <button
                        key={key}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[12px] font-medium transition-colors hover:bg-muted/60"
                        style={{ color: key === sort ? "oklch(0.145 0 0)" : "oklch(0.5 0 0)" }}
                        onClick={() => { setSort(key); setSortOpen(false); }}
                      >
                        {label}
                        {key === sort && <Check className="size-3 text-foreground" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Transaction list */}
            <div className="flex-1 overflow-y-auto overscroll-contain">
              {sorted.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-32">
                  <p className="text-[13px] text-muted-foreground">No transactions this month</p>
                </div>
              ) : (
                <div>
                  {sorted.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center gap-3 px-6 py-3 hover:bg-muted/25 transition-colors border-b border-border/30 last:border-0"
                    >
                      <div
                        className="flex size-9 shrink-0 items-center justify-center rounded-xl text-[16px]"
                        style={{ background: isIncome ? "#FFF1EC" : "oklch(0.95 0 0)" }}
                      >
                        {tx.icon ?? CATEGORY_ICONS[tx.category] ?? "📦"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-medium text-foreground truncate leading-snug">
                          {tx.merchant}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {fmtDate(tx.date)}
                        </p>
                      </div>
                      <span
                        className="shrink-0 tabular-nums text-[13px] font-semibold"
                        style={{ color: isIncome ? "#FE4800" : "oklch(0.3 0 0)" }}
                      >
                        {isIncome ? "+" : "−"}₹{fmt(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
