"use client";

import { useEffect, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Building2, Lock, X, ArrowDownRight, ArrowUpRight } from "lucide-react";
import { InvestedChart } from "./invested-chart";
import { PriceChart, RangeMeter } from "./price-chart";
import type { PortfolioHolding } from "@/lib/portfolio";
import type { Quote } from "@/lib/quotes";

export function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

export function fmtDate(d: Date) {
  return new Date(d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Monogram stand-in — we have no logo assets and won't fake brand marks. */
export function Monogram({
  holding,
  size = 9,
}: {
  holding: PortfolioHolding;
  size?: 8 | 9;
}) {
  const text = holding.symbol
    ? holding.symbol.slice(0, 2)
    : holding.name
        .split(" ")
        .slice(0, 2)
        .map((w) => w[0])
        .join("");

  return (
    <span
      aria-hidden
      className={`grid ${size === 8 ? "size-8" : "size-9"} shrink-0 place-items-center rounded-full bg-muted font-jakarta text-[11px] font-semibold tracking-tight text-foreground/70`}
    >
      {text}
    </span>
  );
}

export function LockChip({ until }: { until: Date }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
      <Lock className="size-3" aria-hidden />
      Locked to{" "}
      {new Date(until).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
    </span>
  );
}

function StatTile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border px-4 py-3">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-jakarta text-[16px] font-semibold tabular-nums text-foreground">
        {children}
      </dd>
    </div>
  );
}

/**
 * Controlled detail panel for one holding. Kept separate from the holdings list
 * so every surface that shows a holding — the overview's two columns, the full
 * holdings table — opens the same panel instead of only the list doing so.
 */
export function HoldingDetailSheet({
  holding: active,
  quote,
  onClose,
}: {
  holding: PortfolioHolding | null;
  quote?: Quote | null;
  onClose: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [active, onClose]);

  const dayMove =
    quote && quote.previousClose
      ? ((quote.price - quote.previousClose) / quote.previousClose) * 100
      : null;

  return (
    <AnimatePresence>
      {active && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.22 }}
            onClick={onClose}
            className="fixed inset-0 z-[200] bg-black/25 backdrop-blur-[2px]"
          />

          <motion.div
            key="panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="holding-detail-title"
            initial={reduceMotion ? { opacity: 0 } : { x: "100%" }}
            animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { x: "100%" }}
            transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="fixed right-0 top-0 bottom-0 z-[201] flex w-[420px] max-w-full flex-col bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between px-6 pt-6">
              <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                Holding details
              </span>
              <button
                ref={closeRef}
                onClick={onClose}
                aria-label="Close holding details"
                className="rounded-lg p-1 text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pb-6">
              {/* Identity */}
              <div className="mt-5 flex items-center gap-3 px-6">
                <Monogram holding={active} />
                <div className="min-w-0">
                  <h2
                    id="holding-detail-title"
                    className="font-jakarta text-[17px] font-bold leading-tight tracking-tight text-foreground"
                  >
                    {active.name}
                  </h2>
                  <p className="text-[12px] text-muted-foreground">
                    {active.symbol ?? active.kind}
                  </p>
                </div>
              </div>

              {/* Live price, when the instrument resolves to a market symbol */}
              {quote ? (
                <>
                  <div className="mt-6 px-6">
                    <p className="text-[12px] text-muted-foreground">
                      {quote.isFund ? "NAV" : "Share price"}
                    </p>
                    <p className="mt-1 font-jakarta text-[30px] font-bold leading-none tracking-tight text-foreground">
                      <span className="font-sans">₹</span>
                      {quote.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                    </p>
                    {dayMove !== null && (
                      <p
                        className={`mt-1.5 flex items-center gap-1 text-[12px] font-medium ${
                          dayMove >= 0 ? "text-emerald-700" : "text-rose-600"
                        }`}
                      >
                        {dayMove >= 0 ? (
                          <ArrowUpRight className="size-3.5" aria-hidden />
                        ) : (
                          <ArrowDownRight className="size-3.5" aria-hidden />
                        )}
                        {Math.abs(dayMove).toFixed(2)}%
                        <span className="font-normal text-muted-foreground">
                          {quote.isFund ? "latest NAV move" : "last session"}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="mt-4 px-2">
                    <PriceChart history={quote.history} />
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-6 px-6">
                    <p className="text-[12px] text-muted-foreground">Invested to date</p>
                    <p className="mt-1 font-jakarta text-[30px] font-bold leading-none tracking-tight text-foreground">
                      <span className="font-sans">₹</span>
                      {fmt(active.invested)}
                    </p>
                    <p className="mt-1.5 flex items-center gap-1 text-[12px] text-muted-foreground">
                      <ArrowUpRight className="size-3.5 text-emerald-700" aria-hidden />
                      <span className="font-medium text-foreground">
                        +₹{fmt(active.spark.lastAdded)}
                      </span>
                      added {fmtDate(active.lastBought)}
                    </p>
                  </div>

                  <div className="mt-4">
                    <InvestedChart data={active.series} height={150} />
                  </div>
                </>
              )}

              {active.lockedUntil && (
                <div className="mx-6 rounded-xl bg-muted px-4 py-3">
                  <p className="flex items-center gap-1.5 text-[12px] font-medium text-foreground">
                    <Lock className="size-3.5" aria-hidden />
                    Cannot be redeemed until {fmtDate(active.lockedUntil)}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                    {active.lockLabel}. A sale before that date is not possible, so no
                    capital-gains figure applies yet.
                  </p>
                </div>
              )}

              {/* Your position */}
              <h3 className="mt-7 px-6 font-jakarta text-[15px] font-bold tracking-tight text-foreground">
                Your position
              </h3>
              <dl className="mt-3 grid grid-cols-2 gap-3 px-6">
                <StatTile label="Total invested">
                  <span className="font-sans">₹</span>
                  {fmt(active.invested)}
                </StatTile>

                {active.units !== null ? (
                  <>
                    <StatTile label="Shares">{fmt(active.units)}</StatTile>
                    <StatTile label="Average price">
                      <span className="font-sans">₹</span>
                      {fmt(active.avgPrice ?? 0)}
                    </StatTile>
                  </>
                ) : (
                  <StatTile label={active.sipAmount !== null ? "Monthly SIP" : "Type"}>
                    {active.sipAmount !== null ? (
                      <>
                        <span className="font-sans">₹</span>
                        {fmt(active.sipAmount)}
                      </>
                    ) : (
                      "Lumpsum"
                    )}
                  </StatTile>
                )}

                <StatTile label="First bought">{fmtDate(active.firstBought)}</StatTile>
              </dl>

              {/* Held in — Origin's account row */}
              <div className="mx-6 mt-3 flex items-center gap-2.5 rounded-xl border border-border px-4 py-3">
                <span
                  aria-hidden
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-foreground/70"
                >
                  <Building2 className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium leading-tight text-foreground">
                    {active.account}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Linked</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[12px] font-medium tabular-nums text-foreground">
                    ₹{fmt(active.invested)}
                  </p>
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    {active.weight.toFixed(1)}% of invested
                  </p>
                </div>
              </div>

              {/* Market stats — only the fields this feed actually carries */}
              {quote && (
                <>
                  <h3 className="mt-7 px-6 text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                    {active.symbol ?? active.name}
                  </h3>
                  <h4 className="px-6 font-jakarta text-[15px] font-bold tracking-tight text-foreground">
                    Stats
                  </h4>

                  <dl className="mt-3 grid grid-cols-2 gap-3 px-6">
                    {quote.volume !== null && (
                      <StatTile label="Volume">
                        {quote.volume.toLocaleString("en-IN")}
                      </StatTile>
                    )}
                    <StatTile label={quote.isFund ? "NAV" : "Last traded"}>
                      <span className="font-sans">₹</span>
                      {quote.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                    </StatTile>
                  </dl>

                  {quote.fiftyTwoWeekLow !== null && quote.fiftyTwoWeekHigh !== null && (
                    <div className="mx-6 mt-3">
                      <RangeMeter
                        low={quote.fiftyTwoWeekLow}
                        high={quote.fiftyTwoWeekHigh}
                        current={quote.price}
                      />
                    </div>
                  )}

                  <p className="mx-6 mt-3 text-[11px] leading-relaxed text-muted-foreground">
                    Market cap, P/E, revenue growth and the company profile need Yahoo&apos;s
                    fundamentals endpoint, which now refuses unauthenticated requests. They
                    are left out rather than guessed.
                  </p>
                </>
              )}

              {/* Purchase history */}
              <h3 className="mt-7 px-6 text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                {active.sipAmount !== null ? "Recent instalments" : "Purchase history"}
              </h3>
              <ul className="mt-3 divide-y divide-border px-6">
                {active.lots.slice(0, 8).map((lot, i) => (
                  <li key={i} className="flex items-center justify-between py-2.5">
                    <span className="text-[12px] text-foreground">{fmtDate(lot.date)}</span>
                    <span className="text-right">
                      <span className="block text-[13px] font-medium tabular-nums text-foreground">
                        <span className="font-sans">₹</span>
                        {fmt(lot.amount)}
                      </span>
                      {lot.units !== null && lot.price !== null && (
                        <span className="block text-[11px] tabular-nums text-muted-foreground">
                          {fmt(lot.units)} @ ₹{fmt(lot.price)}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {active.lots.length > 8 && (
                <p className="mt-3 px-6 text-[12px] text-muted-foreground">
                  Showing the 8 most recent of {active.lots.length}.
                </p>
              )}

              <p className="mx-6 mt-7 border-t border-border pt-4 text-[12px] leading-relaxed text-muted-foreground">
                {quote
                  ? "Prices are live market data. Your position above is cost basis from the account feed — the two are not combined into a profit figure, because this demo's purchase prices are sample data and would not reconcile against today's market."
                  : "This instrument has no market symbol we can resolve, so the figures above are cost basis from your account feed and the chart is money in, not market value."}
              </p>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
