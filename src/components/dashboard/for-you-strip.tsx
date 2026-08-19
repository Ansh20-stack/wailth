"use client";

import Link from "next/link";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Lightbulb } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface ForYouCard {
  badge: string;
  metric: string;
  description: string;
}

export interface TrendPoint {
  label: string;
  value: number;
}

const FOR_YOU_BADGE: Record<string, { bg: string; color: string }> = {
  Spending: { bg: "#fce7f3", color: "#be185d" },
  Budget: { bg: "#dcfce7", color: "#15803d" },
  Income: { bg: "#ede9fe", color: "#7c3aed" },
  Insight: { bg: "#fef3c7", color: "#b45309" },
};

const WINDOW = 6;
const BAR_ACTIVE = "#FE4800";
const BAR_INACTIVE = "#FFD4C2";

function fmt(n: number) {
  return Math.round(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

export function ForYouStrip({
  cards,
  trend,
}: {
  cards: ForYouCard[];
  trend: TrendPoint[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  const update = () => {
    const el = ref.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  };

  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [cards]);

  const scroll = (dir: -1 | 1) => {
    ref.current?.scrollBy({ left: dir * 210, behavior: "smooth" });
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[13px] font-semibold text-foreground">For You</p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous"
            disabled={!canLeft}
            onClick={() => scroll(-1)}
            className="flex size-7 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Next"
            disabled={!canRight}
            onClick={() => scroll(1)}
            className="flex size-7 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      <div
        ref={ref}
        onScroll={update}
        className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {cards.map((card, i) => {
          const style = FOR_YOU_BADGE[card.badge] ?? FOR_YOU_BADGE.Insight;
          return (
            <button
              key={card.badge}
              onClick={() => setOpenIdx(i)}
              className="min-w-[190px] shrink-0 rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md"
            >
              <span
                className="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                style={{ background: style.bg, color: style.color }}
              >
                {card.badge}
              </span>
              <p className="mt-3 font-jakarta text-[20px] font-bold leading-none tracking-tight">
                {card.metric}
              </p>
              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                {card.description}
              </p>
            </button>
          );
        })}
      </div>

      <InsightDialog
        card={openIdx !== null ? cards[openIdx] : null}
        trend={trend}
        onClose={() => setOpenIdx(null)}
      />
    </div>
  );
}

function InsightDialog({
  card,
  trend,
  onClose,
}: {
  card: ForYouCard | null;
  trend: TrendPoint[];
  onClose: () => void;
}) {
  const [start, setStart] = useState(Math.max(0, trend.length - WINDOW));
  const [selLabel, setSelLabel] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  // "Piano" effect — bars rise from the baseline in a staggered cascade on open.
  const [grew, setGrew] = useState(false);

  // Reset the window + selection whenever a new card opens.
  useEffect(() => {
    if (!card) {
      setGrew(false);
      return;
    }
    setStart(Math.max(0, trend.length - WINDOW));
    setSelLabel(null);
    setGrew(false);
    // Wait for the dialog's open animation, then play the cascade.
    const id = setTimeout(() => setGrew(true), 180);
    return () => clearTimeout(id);
  }, [card, trend.length]);

  const visible = trend.slice(start, start + WINDOW);
  const max = Math.max(...visible.map((v) => v.value), 1);
  const avg = visible.length ? visible.reduce((s, v) => s + v.value, 0) / visible.length : 0;
  const selected = visible.find((v) => v.label === selLabel) ?? visible[visible.length - 1];

  return (
    <Dialog open={card !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="gap-0 p-0 sm:max-w-lg">
        <div className="px-6 pt-5 pb-2">
          <DialogTitle className="text-[13px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            Overview
          </DialogTitle>
        </div>

        {card && (
          <>
            {/* Insight headline */}
            <div className="mx-6 rounded-2xl bg-muted/50 p-5">
              <p className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                <span className="flex size-6 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                  <Lightbulb className="size-3.5" />
                </span>
                {card.badge} Insight
              </p>
              <p className="mt-3 font-jakarta text-[34px] font-bold leading-none tracking-tight">
                {card.metric}
              </p>
              <p className="mt-2 text-[13px] leading-snug text-muted-foreground">
                {card.description}
              </p>
            </div>

            {/* Trend */}
            <div className="px-6 pt-6">
              <p className="text-[15px] font-semibold text-foreground">How your spending is trending</p>
              <p className="mt-0.5 text-[13px] text-muted-foreground">See how each month compares.</p>

              {selected && (
                <div className="mt-4 flex items-center justify-between rounded-xl border border-border px-4 py-3">
                  <span className="text-[13px] font-medium text-foreground">{selected.label}</span>
                  <span className="text-[13px] font-semibold tabular-nums text-foreground">
                    ₹{fmt(selected.value)}
                  </span>
                </div>
              )}

              <div className="mt-6 flex items-stretch gap-2">
                <div className="relative flex-1" style={{ height: 120 }}>
                  {/* Average line */}
                  <div
                    className="absolute inset-x-0 border-t border-dashed border-muted-foreground/40"
                    style={{ bottom: `${(avg / max) * 100}%` }}
                  >
                    <span className="absolute -top-4 right-0 text-[11px] text-muted-foreground">
                      ₹{fmt(avg)} average spend
                    </span>
                  </div>
                  {/* Bars */}
                  <div className="flex h-full items-end justify-around gap-3">
                    {visible.map((t, i) => {
                      const lit = selected?.label === t.label || hovered === t.label;
                      const h = Math.max(4, (t.value / max) * 100);
                      return (
                        <button
                          key={t.label}
                          type="button"
                          onClick={() => setSelLabel(t.label)}
                          onMouseEnter={() => setHovered(t.label)}
                          onMouseLeave={() => setHovered(null)}
                          className="flex h-full flex-1 flex-col items-center justify-end"
                        >
                          <div
                            className="w-1.5 rounded-full"
                            style={{
                              height: `${h}%`,
                              background: lit ? BAR_ACTIVE : BAR_INACTIVE,
                              transformOrigin: "bottom",
                              transform: grew ? "scaleY(1)" : "scaleY(0)",
                              transition: `transform 420ms cubic-bezier(0.22,1,0.36,1) ${i * 80}ms, background-color 150ms ease-out`,
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Older months"
                  disabled={start === 0}
                  onClick={() => setStart((s) => Math.max(0, s - 1))}
                  className="flex size-7 items-center justify-center self-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-muted disabled:opacity-30"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label="Newer months"
                  disabled={start + WINDOW >= trend.length}
                  onClick={() => setStart((s) => Math.min(trend.length - WINDOW, s + 1))}
                  className="flex size-7 items-center justify-center self-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-muted disabled:opacity-30"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              {/* Month labels */}
              <div className="mt-2 flex justify-around gap-3 pr-16">
                {visible.map((t) => (
                  <span
                    key={t.label}
                    className={cn(
                      "flex-1 text-center text-[11px]",
                      selected?.label === t.label ? "font-medium text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {t.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-6">
              <Link
                href="/transactions?tab=breakdown"
                className="flex w-full items-center justify-center rounded-full bg-foreground py-3 text-[12px] font-semibold uppercase tracking-wider text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Review spending breakdown
              </Link>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
