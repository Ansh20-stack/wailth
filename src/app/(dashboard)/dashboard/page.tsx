import Link from "next/link";
import { ArrowUpRight, ArrowDownRight, Plus, MoreHorizontal, X, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { auth } from "@/lib/auth";
import { NetWorthChart } from "@/components/dashboard/net-worth-chart";
import { SpendingCalendar } from "@/components/dashboard/spending-calendar";
import { MarketWatchChart } from "@/components/dashboard/market-watch-chart";
import { getMarketBrief } from "@/lib/market";
import {
  getTransactions,
  getTransactionSummary,
  getNetWorth,
  getNetWorthHistory,
  getSpendingCalendarData,
  getSpendingBaseline,
  currentMonth,
} from "@/lib/financial-data";

export const metadata = { title: "Dashboard | WAILTH" };

function SectionLink({ href, label, className }: { href?: string; label: string; className?: string }) {
  const cls = `text-[11px] font-medium tracking-widest uppercase transition-colors inline-flex items-center gap-0.5 ${className ?? "text-muted-foreground hover:text-foreground"}`;

  // No href — a plain heading (the section has no page of its own).
  if (!href) return <span className={cls}>{label}</span>;

  return (
    <Link href={href} className={cls}>
      {label} <span className="text-[13px] leading-none">›</span>
    </Link>
  );
}

export default async function DashboardPage() {
  const session = await auth();
  const firstName = session?.user?.name?.split(" ")[0] ?? "there";
  const userId = session?.user?.id ?? "";

  const month = currentMonth();
  const now = new Date();

  const [market, summary, recentRows, calendarData, netWorth, netWorthHistory, baseline] =
    await Promise.all([
      getMarketBrief(),
      getTransactionSummary(userId, month),
      getTransactions(userId, { month }),
      getSpendingCalendarData(month),
      getNetWorth(),
      getNetWorthHistory(),
      getSpendingBaseline(),
    ]);

  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const budgetSpent = summary.totalExpenses;
  // Baseline derived from the user's own trailing months, not a fixed target.
  const budget = baseline.amount;
  const budgetPct = budget > 0 ? Math.min(100, Math.round((budgetSpent / budget) * 100)) : 0;

  const recentTxs = recentRows.slice(0, 6);

  // Net worth change vs previous month (last two history points)
  const prevNW = netWorthHistory[netWorthHistory.length - 2]?.value ?? netWorth;
  const nwChange = netWorth - prevNW;
  const nwChangePct = prevNW > 0 ? ((nwChange / prevNW) * 100).toFixed(1) : "0.0";

  const monthLabel = now.toLocaleDateString("en-IN", { month: "long" });
  const todayDay = now.getDate();

  function fmt(n: number) {
    return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">

      {/* Header */}
      <header className="shrink-0 px-8 pt-6 pb-0 bg-white">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="font-jakarta text-[28px] font-bold tracking-tight text-foreground leading-none">
              {greeting}, {firstName}
            </h1>
            <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-widest mt-1">
              {now.toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
        </div>
        <div className="mt-4 h-px bg-border" />
      </header>

      <div className="flex flex-1 mt-6 overflow-hidden">

        {/* ── Main ── */}
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[820px] space-y-8 px-8 pb-7">

            {/* Net Worth */}
            <div style={{
              position: "relative",
              borderRadius: "20px",
              background: "rgba(250, 250, 250, 0.18)",
              backdropFilter: "blur(8px) saturate(60%)",
              WebkitBackdropFilter: "blur(8px) saturate(60%)",
              border: "0px solid rgba(255, 255, 255, 0.2)",
              boxShadow: "-4px 12px 20px 0 rgba(51, 51, 51, 0.22), inset 0px 0px 4px 2px rgba(255, 255, 255, 0.45)",
              overflow: "hidden",
            }}>
              <div className="relative z-10">
                <div className="flex items-center justify-between px-5 pt-5">
                  <SectionLink label="Net Worth" />
                  <div className="flex items-center gap-0.5">
                    <button aria-label="Net worth options" className="rounded-lg p-1.5 text-muted-foreground/60 hover:bg-muted hover:text-foreground transition-colors">
                      <MoreHorizontal className="size-4" />
                    </button>
                    <button aria-label="Add account" className="rounded-lg p-1.5 text-muted-foreground/60 hover:bg-muted hover:text-foreground transition-colors">
                      <Plus className="size-4" />
                    </button>
                  </div>
                </div>

                <div className="px-5 mt-2 mb-3">
                  <p className="font-jakarta text-[38px] font-bold leading-none tracking-tight text-foreground">
                    <span className="font-sans">₹</span>{fmt(netWorth)}
                  </p>
                  <p className={`mt-1.5 flex items-center gap-1 text-[13px] font-medium ${nwChange >= 0 ? "text-emerald-600" : "text-rose-500"}`}>
                    {nwChange >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                    ₹{fmt(Math.abs(nwChange))}{" "}
                    <span className="text-muted-foreground font-normal">
                      ({nwChange >= 0 ? "+" : "-"}{nwChangePct}% this month)
                    </span>
                  </p>
                </div>

                <NetWorthChart data={netWorthHistory} />

                <div className="border-t border-white/25">
                  <button className="flex w-full items-center justify-center gap-1.5 py-3 text-[12px] font-medium text-muted-foreground hover:text-foreground transition-colors">
                    <Plus className="size-3.5" />
                    Add account
                  </button>
                </div>
              </div>
            </div>

            {/* Spent this month */}
            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-5 pt-5">
                <SectionLink href="/transactions" label={`Spent in ${monthLabel}`} />
                <button aria-label="Spending options" className="rounded-lg p-1.5 text-muted-foreground/60 hover:bg-muted hover:text-foreground transition-colors">
                  <MoreHorizontal className="size-4" />
                </button>
              </div>

              <div className="px-5 mt-2 mb-4">
                <p className="font-jakarta text-[28px] font-bold leading-none tracking-tight text-foreground">
                  <span className="font-sans">₹</span>{fmt(budgetSpent)}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[13px] text-muted-foreground font-normal">
                  <ArrowDownRight className="size-3.5 text-rose-500" />
                  of ₹{fmt(budget)} typical ({baseline.monthsUsed}-month median)
                </p>
              </div>

              <div className="px-5 grid grid-cols-[1fr_auto] gap-8">
                <SpendingCalendar
                  data={calendarData}
                  month={month}
                  today={todayDay}
                />

                {/* Recent transactions */}
                <div className="w-[220px] shrink-0">
                  <p className="mb-3 text-[11px] font-medium tracking-widest text-muted-foreground uppercase">
                    Recent
                  </p>
                  <div className="space-y-3">
                    {recentTxs.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-base leading-none shrink-0">{tx.icon ?? "📦"}</span>
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-medium text-foreground leading-tight">
                              {tx.merchant}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {tx.date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                            </p>
                          </div>
                        </div>
                        <span className={`shrink-0 text-[12px] font-medium tabular-nums ${tx.type === "income" ? "text-emerald-600" : "text-foreground"}`}>
                          {tx.type === "income" ? "+" : "−"}₹{fmt(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border-t border-border mt-4">
                <Link
                  href="/transactions"
                  className="flex w-full items-center justify-center py-3 text-[12px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  View all transactions →
                </Link>
              </div>
            </div>

          </div>
        </main>

        {/* ── Right panel ── */}
        <aside className="w-[272px] shrink-0 overflow-y-auto px-4 pb-5 space-y-4">

          {/* Personal Recap */}
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 pt-4 pb-0">
              <span className="text-[10px] font-medium tracking-widest text-muted-foreground uppercase">
                Personal Recap
              </span>
              <button aria-label="Close" className="rounded p-0.5 text-muted-foreground/60 hover:text-foreground transition-colors">
                <X className="size-3.5" />
              </button>
            </div>

            <div className="mx-4 mt-3 flex gap-2">
              {market.indices.length > 0 ? market.indices.map((idx) => {
                const up = idx.changePct > 0;
                const flat = Math.abs(idx.changePct) < 0.25;
                return (
                  <div key={idx.name} className="flex-1 rounded-xl bg-muted/50 px-3 py-2">
                    <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">{idx.name}</p>
                    <p className="font-jakarta font-bold text-[13px] leading-tight mt-0.5">
                      {idx.value.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                    </p>
                    <p className={`flex items-center gap-0.5 text-[11px] font-medium mt-0.5 ${flat ? "text-muted-foreground" : up ? "text-emerald-600" : "text-rose-500"}`}>
                      {flat ? <Minus className="size-3" /> : up ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                      {up && "+"}{idx.changePct.toFixed(2)}%
                    </p>
                  </div>
                );
              }) : (
                <div className="flex-1 rounded-xl bg-muted/50 px-3 py-2 text-[11px] text-muted-foreground">
                  Market data unavailable
                </div>
              )}
            </div>

            <div className="px-4 pt-3 pb-4">
              <h3 className="font-jakarta font-bold text-[15px] leading-snug">Daily market brief</h3>
              <p className="mt-1 text-[12px] text-muted-foreground leading-relaxed">{market.headline}</p>
              <p className="mt-1.5 text-[11px] text-muted-foreground/70 leading-relaxed italic">{market.context}</p>
            </div>
          </div>

          {/* Budget */}
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 pt-4">
              <SectionLink href="/transactions" label={`Budget in ${monthLabel}`} />
              <button aria-label="Add budget" className="rounded-lg p-1.5 text-muted-foreground/60 hover:bg-muted hover:text-foreground transition-colors">
                <Plus className="size-4" />
              </button>
            </div>
            <div className="px-4 pt-2 pb-4">
              <div className="flex items-baseline gap-1.5">
                <p className="font-jakarta text-[26px] font-bold leading-none">
                  <span className="font-sans">₹</span>{fmt(budgetSpent)}
                </p>
                <span className="text-[12px] text-muted-foreground">
                  of <span className="font-sans">₹</span>{fmt(budget)}
                </span>
              </div>
              <div className="mt-3 space-y-1">
                <Progress value={budgetPct} className="h-2" />
                <p className="text-right text-[11px] text-muted-foreground">{budgetPct}%</p>
                <p className="text-[10px] text-muted-foreground/60 mt-0.5">
                  Monthly · resets 1 {new Date(now.getFullYear(), now.getMonth() + 1, 1).toLocaleDateString("en-IN", { month: "short" })}
                </p>
              </div>
            </div>
          </div>

          {/* Credit Score */}
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 pt-4">
              <SectionLink href="/credit" label="Credit Score" />
              <button aria-label="Credit score options" className="rounded-lg p-1.5 text-muted-foreground/60 hover:bg-muted hover:text-foreground transition-colors">
                <Plus className="size-4" />
              </button>
            </div>
            <div className="px-4 pt-2 pb-4">
              <div className="flex items-baseline justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="font-jakarta text-[32px] font-bold leading-none tracking-tight">765</span>
                  <span className="text-[12px] text-emerald-600 font-medium">+12 this month</span>
                </div>
                <span className="text-[12px] font-semibold text-emerald-600">Very Good</span>
              </div>
              <div className="mt-3 relative h-2">
                <div
                  className="absolute inset-0 rounded-full"
                  style={{ background: "linear-gradient(to right, #ef4444 0%, #f97316 20%, #eab308 45%, #84cc16 68%, #22c55e 100%)" }}
                />
                <div
                  className="absolute top-1/2 w-3 h-3 rounded-full bg-white border-[1.5px] border-emerald-500 shadow-sm"
                  style={{ left: "77.5%", transform: "translate(-50%, -50%)" }}
                />
              </div>
              <div className="relative mt-1 h-4">
                <span className="absolute text-[10px] text-muted-foreground" style={{ left: "77.5%", transform: "translateX(-50%)" }}>
                  You
                </span>
              </div>
            </div>
          </div>

          {/* Market Watch */}
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 pt-4">
              <SectionLink label="Market Watch" />
              <button aria-label="Market watch options" className="rounded-lg p-1.5 text-muted-foreground/60 hover:bg-muted hover:text-foreground transition-colors">
                <Plus className="size-4" />
              </button>
            </div>
            <p className="px-4 pt-1 text-[11px] text-muted-foreground">
              {market.indices[0]?.name ?? "Nifty 50"} · last 30 sessions
            </p>
            <div className="pb-2">
              <MarketWatchChart
                data={market.history}
                indexName={market.indices[0]?.name ?? "Nifty 50"}
              />
            </div>
          </div>

        </aside>
      </div>
    </div>
  );
}
