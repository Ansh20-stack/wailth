"use client";

import { useState } from "react";
import { Repeat, ChevronLeft, ChevronRight, Link2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { DONUT_COLORS } from "./category-donut-chart";
import { cn } from "@/lib/utils";
import type { TransactionRow, MerchantHistory } from "@/lib/financial-data";

const WINDOW = 5;
const BAR_MAX_H = 140;
const BAR_MIN_H = 6;
const BAR_ACTIVE = "#FE4800";
const BAR_INACTIVE = "#FFD4C2";
const BAR_AMOUNT = "#FE4800";

function fmt(n: number) {
  return Math.round(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function MerchantIcon({ icon, category, size = 8 }: { icon: string | null; category: string; size?: number }) {
  const color = DONUT_COLORS[category] ?? DONUT_COLORS.Other;
  return (
    <div
      className={cn("flex shrink-0 items-center justify-center rounded-xl", size === 8 ? "size-8 text-[15px]" : "size-11 text-[22px]")}
      style={{ background: color + "22" }}
    >
      {icon ?? "📦"}
    </div>
  );
}

function nextDueDate(date: Date): Date {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dom = new Date(date).getDate();
  let next = new Date(today.getFullYear(), today.getMonth(), dom);
  if (next.getTime() < today.getTime()) {
    next = new Date(today.getFullYear(), today.getMonth() + 1, dom);
  }
  return next;
}

export function MerchantDetailItem({
  tx,
  subtitle,
  history,
}: {
  tx: TransactionRow;
  subtitle: string;
  history: MerchantHistory;
}) {
  const isIncome = tx.type === "income";
  // Default the visible window to the most recent WINDOW months.
  const [start, setStart] = useState(Math.max(0, history.months.length - WINDOW));
  const [hovered, setHovered] = useState<string | null>(null);
  // Grow the bars from the baseline each time the sheet opens (matches the
  // time-period graph's mount animation). Kept uncontrolled — we only listen
  // to open changes to (re)trigger the transition.
  const [grew, setGrew] = useState(false);
  const visible = history.months.slice(start, start + WINDOW);
  const curKey = history.months[history.months.length - 1]?.month;
  const maxTotal = Math.max(1, ...visible.map((m) => m.total));

  const due = nextDueDate(tx.date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <Sheet
      onOpenChange={(next) => {
        setGrew(false);
        // Wait for the sheet's slide-in, then play the staggered cascade.
        if (next) setTimeout(() => setGrew(true), 200);
      }}
    >
      <SheetTrigger
        render={
          <button className="flex w-full items-center justify-between border-t border-border/50 px-4 py-2.5 text-left transition-colors hover:bg-muted/30" />
        }
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <MerchantIcon icon={tx.icon} category={tx.category} />
          <span className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-foreground">{tx.merchant}</span>
            <span className="block text-[11px] text-muted-foreground">{subtitle}</span>
          </span>
        </span>
        <span
          className={cn(
            "ml-2 shrink-0 tabular-nums text-[12px] font-medium",
            isIncome ? "text-emerald-600" : "text-muted-foreground",
          )}
        >
          {isIncome ? "+" : "−"}₹{fmt(tx.amount)}
        </span>
      </SheetTrigger>

      <SheetContent side="right" className="w-[400px] max-w-full gap-0 overflow-y-auto p-0 sm:max-w-[400px]">
        <SheetHeader className="px-6 pt-5 pb-0">
          <SheetTitle className="text-[13px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            Merchant Detail
          </SheetTitle>
        </SheetHeader>

        {/* Merchant + recurring line */}
        <div className="flex flex-col items-center gap-2 px-6 pt-6 pb-5">
          <div className="flex items-center gap-3">
            <MerchantIcon icon={tx.icon} category={tx.category} size={11} />
            <p className="text-[22px] font-semibold tracking-tight text-foreground">{tx.merchant}</p>
          </div>
          <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <Repeat className="size-3.5" />
            ₹{fmt(tx.amount)} Monthly ({isIncome ? "Expected" : "Due"} on {due})
          </p>
        </div>

        {/* Monthly spend bars — styled like the cash-flow detail chart */}
        <div className="relative px-6 pb-5">
          <button
            type="button"
            disabled={start === 0}
            onClick={() => setStart((s) => Math.max(0, s - 1))}
            className="absolute top-1/2 left-2 z-10 flex size-8 -translate-y-1/2 items-center justify-center rounded-full border border-border/60 bg-white shadow-md transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-20"
          >
            <ChevronLeft className="size-4" />
          </button>

          <div className="flex items-end justify-around gap-1.5" style={{ height: BAR_MAX_H + 28 }}>
            {visible.map((m, i) => {
              const isActive = m.month === curKey;
              const lit = isActive || hovered === m.month;
              const barH = m.total > 0
                ? Math.max(BAR_MIN_H, Math.round((m.total / maxTotal) * BAR_MAX_H))
                : BAR_MIN_H;
              const showAmt = m.total > 0 && barH >= 28;
              return (
                <div
                  key={m.month}
                  className="flex flex-1 cursor-default flex-col items-center gap-1"
                  onMouseEnter={() => !isActive && setHovered(m.month)}
                  onMouseLeave={() => setHovered(null)}
                >
                  <div
                    className="relative flex w-full items-end justify-center overflow-hidden rounded-t-md"
                    style={{
                      height: grew ? barH : 0,
                      background: lit ? BAR_ACTIVE : BAR_INACTIVE,
                      transition: `height 450ms cubic-bezier(0.22,1,0.36,1) ${i * 80}ms, background-color 150ms ease-out`,
                    }}
                  >
                    {showAmt && (
                      <span
                        className="px-0.5 pb-1.5 text-center text-[9px] leading-none font-semibold"
                        style={{ color: lit ? "#fff" : BAR_AMOUNT }}
                      >
                        ₹{fmt(m.total)}
                      </span>
                    )}
                  </div>
                  {!showAmt && m.total > 0 && (
                    <span className="text-[9px] font-medium" style={{ color: lit ? BAR_ACTIVE : BAR_AMOUNT }}>
                      ₹{fmt(m.total)}
                    </span>
                  )}
                  {m.total === 0 && <span className="text-[9px] text-muted-foreground/40">—</span>}
                  <span
                    className="text-[9px] leading-none font-medium"
                    style={{ color: lit ? "oklch(0.145 0 0)" : "oklch(0.56 0 0)" }}
                  >
                    {m.label}
                  </span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={start + WINDOW >= history.months.length}
            onClick={() => setStart((s) => Math.min(history.months.length - WINDOW, s + 1))}
            className="absolute top-1/2 right-2 z-10 flex size-8 -translate-y-1/2 items-center justify-center rounded-full border border-border/60 bg-white shadow-md transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-20"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-2 border-t border-border/60 px-6 py-4 text-center">
          <Stat label="This month" value={`${history.thisMonthCount}x`} />
          <Stat label={isIncome ? "Avg. received" : "Avg. spent"} value={`₹${fmt(history.avgSpent)}`} />
          <Stat label={`${history.prevYear} total`} value={`₹${fmt(history.prevYearTotal)}`} />
          <Stat label={`${history.curYear} total`} value={`₹${fmt(history.curYearTotal)}`} />
        </div>

        {/* Footer */}
        {history.thisMonthCount === 0 && (
          <div className="flex flex-col items-center gap-2 border-t border-border/60 px-6 py-8 text-center text-muted-foreground">
            <Link2 className="size-5" />
            <p className="max-w-[240px] text-[13px]">
              No transactions found in your accounts for the selected month
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <span className="text-[13px] font-semibold tabular-nums text-foreground">{value}</span>
    </div>
  );
}
