"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Coins,
  Landmark,
  LineChart,
  Scale,
  Sparkles,
  TrendingUp,
} from "lucide-react";

import { InvestedChart } from "./invested-chart";
import { HoldingDetailSheet, Monogram } from "./holding-detail-sheet";
import { BenchmarkChart } from "./benchmark-chart";
import { AllocationBar } from "./allocation-bar";
import type { Portfolio, SleeveKey } from "@/lib/portfolio";
import type { BenchmarkComparison, BenchmarkKey } from "@/lib/benchmark";
import type { Quote } from "@/lib/quotes";

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

/**
 * Age of an account's last activity, relative to `now`.
 *
 * `now` is passed in rather than read from the clock: this component renders on
 * the server and again on the client, and a reading taken at each would
 * occasionally land in different day buckets ("Yesterday" vs "2 days ago"),
 * which React reports as a hydration mismatch.
 */
function relativeDay(d: Date | null, now: number) {
  if (!d) return "No activity on record";
  const days = Math.floor((now - new Date(d).getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? "1 month ago" : `${months} months ago`;
}

const SLEEVE_ICONS: Record<SleeveKey, typeof Landmark> = {
  market: TrendingUp,
  retirement: Landmark,
  fixed: Coins,
};

const SLEEVE_GROUPS: { key: SleeveKey; heading: string }[] = [
  { key: "market", heading: "Investments" },
  { key: "retirement", heading: "Retirement" },
  { key: "fixed", heading: "Deposits" },
];

function CardLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
      {children}
    </span>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      {children}
    </div>
  );
}

function PillLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded-full border border-border px-3 py-1 text-[11px] font-medium uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {children}
    </Link>
  );
}

/** Contribution history for one holding. Not a price line — see portfolio.ts. */
function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) {
    return <div className="h-5 w-16" aria-hidden />;
  }

  const max = Math.max(...points);
  const min = Math.min(...points);
  const span = max - min || 1;
  const d = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * 62 + 1;
      const y = 18 - ((p - min) / span) * 16;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox="0 0 64 20" className="h-5 w-16 shrink-0" aria-hidden>
      <path d={d} fill="none" stroke="#FE4800" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function PortfolioOverview({
  portfolio: p,
  benchmarks,
  quotes,
  renderedAt,
}: {
  portfolio: Portfolio;
  benchmarks: Partial<Record<BenchmarkKey, BenchmarkComparison | null>>;
  quotes: Record<string, Quote | null>;
  /** Server-rendered timestamp, so relative labels agree across hydration. */
  renderedAt: number;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [chartType, setChartType] = useState<"area" | "compare">("area");
  const [openHolding, setOpenHolding] = useState<string | null>(null);
  const holdingFocusRef = useRef<HTMLElement | null>(null);

  const activeHolding = p.holdings.find((h) => h.key === openHolding) ?? null;

  function openHoldingPanel(key: string, el: HTMLElement) {
    holdingFocusRef.current = el;
    setOpenHolding(key);
  }

  function closeHoldingPanel() {
    setOpenHolding(null);
    holdingFocusRef.current?.focus();
  }

  const canCompare = Object.values(benchmarks).some(Boolean);

  const selected = p.accounts.find((a) => a.id === selectedId) ?? null;
  const series = selected ? selected.series : p.investedSeries;
  const headlineValue = selected ? selected.balance : p.totalValue;
  const gain = selected ? selected.gain : p.marketSleeve.gain;
  const gainPct = selected ? selected.gainPct : p.marketSleeve.gainPct;

  // Right column of the holdings card: what capital moved into recently. Origin
  // shows price movers here; without a price feed that column would be fiction,
  // so it shows real contribution history instead.
  const recentlyAdded = [...p.holdings]
    .sort((a, b) => b.lastBought.getTime() - a.lastBought.getTime())
    .slice(0, 3);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[268px_1fr]">
      {/* ── Left rail ── */}
      <div className="space-y-4">
        {/* Accounts */}
        <Card>
          <div className="flex items-center justify-between px-4 pt-4">
            <CardLabel>Accounts</CardLabel>
            {selected && (
              <button
                onClick={() => setSelectedId(null)}
                className="rounded-full border border-border px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                All
              </button>
            )}
          </div>

          <div className="mt-2 px-2 pb-2">
            {SLEEVE_GROUPS.map(({ key, heading }) => {
              const group = p.accounts.filter((a) => a.sleeve === key);
              if (group.length === 0) return null;
              const Icon = SLEEVE_ICONS[key];

              return (
                <div key={key}>
                  <p className="px-2 pb-1 pt-2.5 text-[12px] font-medium text-muted-foreground">
                    {heading}
                  </p>
                  {group.map((a) => {
                    const isSelected = a.id === selectedId;
                    return (
                      <button
                        key={a.id}
                        onClick={() => setSelectedId(isSelected ? null : a.id)}
                        aria-pressed={isSelected}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          isSelected
                            ? "border border-border bg-white shadow-sm"
                            : "border border-transparent hover:bg-muted/60"
                        }`}
                      >
                        <span
                          aria-hidden
                          className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-foreground/70"
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-medium leading-tight text-foreground">
                            {a.name}
                          </span>
                          <span className="block truncate text-[11px] text-muted-foreground">
                            • {relativeDay(a.lastActivity, renderedAt)}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-[12px] font-medium tabular-nums text-foreground">
                            ₹{fmt(a.balance)}
                          </span>
                          <span className="block text-[11px] tabular-nums text-muted-foreground">
                            {a.gainPct !== null ? `+${a.gainPct.toFixed(1)}% ↗` : `${a.weight.toFixed(0)}%`}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </Card>

        {/* Ask the advisor — Origin's "question of the day" slot, wired to the
            advisor this product actually ships. */}
        <Card>
          <div className="px-4 pt-4">
            <CardLabel>Question of the day</CardLabel>
          </div>
          <div className="px-4 pt-3 pb-4">
            <p className="font-jakarta text-[15px] font-bold leading-snug tracking-tight text-foreground">
              How much of my portfolio is locked in?
            </p>
            <Link
              href="/advisor?q=How%20much%20of%20my%20portfolio%20is%20locked%20in%3F"
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-border px-3 py-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Sparkles className="size-3.5" aria-hidden />
              Ask advisor
            </Link>
          </div>
        </Card>

        {/* Recent activity */}
        <Card>
          <div className="px-4 pt-4">
            <CardLabel>Recent activity</CardLabel>
          </div>
          <ul className="mt-2 divide-y divide-border pb-1">
            {p.activity.slice(0, 6).map((a) => (
              <li key={a.id} className="flex items-center gap-2.5 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium leading-tight text-foreground">
                    {a.label}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {new Date(a.date).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                    })}
                    {a.sublabel ? ` · ${a.sublabel}` : ""}
                  </p>
                </div>
                <span
                  className={`shrink-0 text-[12px] font-medium tabular-nums ${
                    a.direction === "in" ? "text-emerald-700" : "text-foreground"
                  }`}
                >
                  {a.direction === "in" ? "+" : "−"}₹{fmt(a.amount)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* ── Main column ── */}
      <div className="space-y-4">
        {/* Portfolio + chart */}
        <Card>
          <div className="flex items-center justify-between px-5 pt-5">
            <CardLabel>Portfolio</CardLabel>
            <div
              className="flex items-center gap-0.5 rounded-full border border-border p-0.5"
              role="group"
              aria-label="Chart type"
            >
              {(
                [
                  ["area", LineChart, "Value over time"],
                  ...(canCompare
                    ? ([["compare", Scale, "Compare with an index"]] as const)
                    : []),
                ] as const
              ).map(([kind, Icon, label]) => (
                <button
                  key={kind}
                  onClick={() => setChartType(kind)}
                  aria-pressed={chartType === kind}
                  aria-label={label}
                  className={`rounded-full p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    chartType === kind
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="size-3.5" />
                </button>
              ))}
            </div>
          </div>

          {chartType === "compare" ? (
            <BenchmarkChart comparisons={benchmarks} />
          ) : (
          <>
          <div className="px-5 pt-3">
            {selected && (
              <p className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-foreground">
                <Activity className="size-3" aria-hidden />
                {selected.name}
              </p>
            )}
            <p className="text-[12px] text-muted-foreground">
              {selected ? "Account balance" : "Total balance"}
            </p>
            <p className="mt-0.5 font-jakarta text-[34px] font-bold leading-none tracking-tight text-foreground">
              <span className="font-sans">₹</span>
              {fmt(headlineValue)}
            </p>

            {gain !== null && gainPct !== null ? (
              <p className="mt-1.5 flex items-center gap-1 text-[13px] font-medium text-emerald-700">
                <TrendingUp className="size-3.5" aria-hidden />+₹{fmt(gain)}
                <span className="font-normal text-muted-foreground">
                  (+{gainPct.toFixed(1)}% vs invested)
                </span>
              </p>
            ) : (
              <p className="mt-1.5 text-[12px] text-muted-foreground">
                Opened before the statement window — return not derivable from this feed.
              </p>
            )}
          </div>

          <div className="mt-4">
            <InvestedChart data={series} />
          </div>
          </>
          )}
        </Card>

        {/* Holdings */}
        <Card>
          <div className="flex items-center justify-between px-5 pt-5">
            <CardLabel>Holdings</CardLabel>
            <PillLink href="/portfolio?tab=holdings">See all holdings</PillLink>
          </div>

          <div className="grid gap-x-8 gap-y-6 px-5 pt-4 pb-5 md:grid-cols-2">
            <div>
              <p className="text-[13px] font-semibold text-foreground">Total invested</p>
              <ul className="mt-3 space-y-3.5">
                {p.holdings.slice(0, 3).map((h) => (
                  <li key={h.key}>
                    <button
                      onClick={(e) => openHoldingPanel(h.key, e.currentTarget)}
                      className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Monogram holding={h} size={8} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-medium leading-tight text-foreground">
                          {h.symbol ?? h.name}
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {h.name}
                        </span>
                      </span>
                      <span className="shrink-0 text-[12px] font-medium tabular-nums text-foreground">
                        ₹{fmt(h.invested)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-[13px] font-semibold text-foreground">Recently added</p>
              <ul className="mt-3 space-y-3.5">
                {recentlyAdded.map((h) => (
                  <li key={h.key}>
                    <button
                      onClick={(e) => openHoldingPanel(h.key, e.currentTarget)}
                      className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Monogram holding={h} size={8} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-medium leading-tight text-foreground">
                          {h.symbol ?? h.name}
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {new Date(h.lastBought).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                          })}
                        </span>
                      </span>
                      <Sparkline points={h.spark.points} />
                      <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                        +₹{fmt(h.spark.lastAdded)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>

        {/* Asset allocation */}
        <Card>
          <div className="flex items-center justify-between px-5 pt-5">
            <CardLabel>Asset allocation</CardLabel>
            <PillLink href="/portfolio?tab=holdings">See all assets</PillLink>
          </div>
          <div className="px-5 pt-4 pb-5">
            <AllocationBar
              slices={p.allocation}
              caption="Share of total portfolio value, as reported by each linked account."
            />
          </div>
        </Card>
      </div>

      <HoldingDetailSheet
        holding={activeHolding}
        quote={activeHolding ? quotes[activeHolding.key] : null}
        onClose={closeHoldingPanel}
      />
    </div>
  );
}
