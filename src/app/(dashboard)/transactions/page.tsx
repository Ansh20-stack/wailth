import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Suspense } from "react";
import { MonthSelect } from "@/components/dashboard/month-select";
import { PillTabBar } from "@/components/ui/pill-tab-bar";

const SPENDINGS_TABS = ["Overview", "Breakdown", "Recurring", "Transactions"] as const;
type SpendingsTab = (typeof SPENDINGS_TABS)[number];
import { auth } from "@/lib/auth";
import {
  getTransactions,
  getTransactionSummary,
  getSpendingByDay,
  getSpendingByCategory,
  getMonthlyHistory,
  getWeeklyHistory,
  getRecurringMerchants,
  getSpendingBaseline,
  getMerchantHistory,
  currentMonth,
  prevMonth,
} from "@/lib/financial-data";
import { CumulativeSpendingChart } from "@/components/dashboard/cumulative-spending-chart";
import { CategoryDonutChart, DONUT_COLORS } from "@/components/dashboard/category-donut-chart";
import { CategoryBreakdownSection } from "@/components/dashboard/category-breakdown-section";
import { BreakdownTimePeriod } from "@/components/dashboard/breakdown-time-period";
import { CashFlowCard } from "@/components/dashboard/cash-flow-card";
import { TransactionItem } from "@/components/dashboard/transaction-item";
import { MerchantDetailItem } from "@/components/dashboard/merchant-detail-item";
import { CATEGORY_ICONS } from "@/lib/transaction-categories";
import { ForYouStrip } from "@/components/dashboard/for-you-strip";

export const metadata = { title: "Spendings | WAILTH" };

const SUBSCRIPTION_CATEGORIES = new Set(["Entertainment"]);

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function fmtDate(d: Date) {
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function shortMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long" });
}

// Days until this bill's next monthly occurrence (based on its day-of-month).
function nextMonthlyDue(date: Date): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dom = new Date(date).getDate();
  let next = new Date(today.getFullYear(), today.getMonth(), dom);
  if (next.getTime() < today.getTime()) {
    next = new Date(today.getFullYear(), today.getMonth() + 1, dom);
  }
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

function dueLabel(daysUntil: number): string {
  if (daysUntil <= 0) return "Monthly · due today";
  return `Monthly · in ${daysUntil} day${daysUntil === 1 ? "" : "s"}`;
}

function CardLabel({
  children,
  variant = "eyebrow",
}: {
  children: React.ReactNode;
  variant?: "section" | "card" | "eyebrow";
}) {
  if (variant === "section") return <p className="text-[13px] font-semibold text-foreground">{children}</p>;
  if (variant === "card") return <p className="text-[12px] font-semibold text-foreground">{children}</p>;
  return <p className="text-[11px] font-medium text-muted-foreground">{children}</p>;
}

function MerchantIcon({ icon, category }: { icon: string | null; category: string }) {
  const color = DONUT_COLORS[category] ?? DONUT_COLORS.Other;
  return (
    <div
      className="flex size-8 shrink-0 items-center justify-center rounded-xl text-[15px]"
      style={{ background: color + "22" }}
    >
      {icon ?? "📦"}
    </div>
  );
}

interface Props {
  searchParams: Promise<{ compare?: string; tab?: string }>;
}

export default async function SpendingsPage({ searchParams }: Props) {
  const session = await auth();
  const userId = session?.user?.id ?? "";

  const sp = await searchParams;
  const month = currentMonth();
  const compareMonth = sp.compare ?? prevMonth(month);
  const rawTab = sp.tab ?? "";
  const activeTab: SpendingsTab =
    rawTab === "breakdown"    ? "Breakdown"    :
    rawTab === "recurring"    ? "Recurring"    :
    rawTab === "transactions" ? "Transactions" : "Overview";

  const monthOptions: { value: string; label: string }[] = [];
  {
    const [cy, cm] = month.split("-").map(Number);
    for (let i = 1; i <= 12; i++) {
      let y = cy;
      let m = cm - i;
      while (m <= 0) { m += 12; y--; }
      const value = `${y}-${String(m).padStart(2, "0")}`;
      const label = new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
      });
      monthOptions.push({ value, label });
    }
  }

  const [summary, currentSpend, prevSpend, categories, transactions, prevCategoryData, monthlyHistory, weeklyHistory, recurringMerchants, spendingBaseline] = await Promise.all([
    getTransactionSummary(userId, month),
    getSpendingByDay(userId, month),
    getSpendingByDay(userId, compareMonth),
    getSpendingByCategory(userId, month),
    getTransactions(userId, { month }),
    getSpendingByCategory(userId, prevMonth(month)),
    getMonthlyHistory(18),
    getWeeklyHistory(6),
    getRecurringMerchants(),
    getSpendingBaseline(),
  ]);

  const chartData = currentSpend.map((d, i) => ({
    day: d.day,
    current: d.amount,
    previous: prevSpend[i]?.amount ?? 0,
  }));

  const recentExpenses = [...transactions]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .filter((tx) => tx.type === "expense")
    .slice(0, 5);

  const billMerchants = new Set(
    recurringMerchants.filter((r) => r.isBill).map((r) => r.merchant),
  );
  const recurringMerchantNames = new Set(recurringMerchants.map((r) => r.merchant));

  const recurringTxs = transactions
    .filter((tx) => tx.type === "expense" && recurringMerchantNames.has(tx.merchant))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  // Upcoming bills + income (payroll) — one per merchant, soonest first.
  // Membership comes from real recurrence detection: charged in >= 3 distinct
  // months on a steady amount. A category allowlist used to stand in for this,
  // which labelled one-off Household expenses "Monthly · in N days".
  const seenRecurring = new Set<string>();
  const upcomingRecurring = transactions
    .filter(
      (tx) =>
        tx.type === "income" ||
        (tx.type === "expense" && billMerchants.has(tx.merchant)),
    )
    .filter((tx) => !seenRecurring.has(tx.merchant) && seenRecurring.add(tx.merchant) !== null)
    .map((tx) => ({ tx, daysUntil: nextMonthlyDue(tx.date) }))
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, 5);

  // Per-merchant spend history for the recurring detail sheet.
  const recurringWithHistory = await Promise.all(
    upcomingRecurring.map(async ({ tx, daysUntil }) => ({
      tx,
      daysUntil,
      history: await getMerchantHistory(userId, tx.merchant),
    })),
  );

  // The Recurring tab shows everything that genuinely repeats, including
  // variable spend like food delivery — it just isn't given a due date.
  const allRecurringTxs = transactions
    .filter((tx) => tx.type === "expense" && recurringMerchantNames.has(tx.merchant))
    .sort((a, b) => b.amount - a.amount);

  const allTxsSorted = [...transactions].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  const expenseCategories = categories.filter((c) => c.category !== "Income");
  const topCategory = expenseCategories[0] ?? null;
  const remaining = spendingBaseline.amount - summary.totalExpenses;
  const curLabel = shortMonth(month);
  const prevLabel = shortMonth(compareMonth);
  const prevTotal = prevSpend.reduce((s, d) => s + d.amount, 0);
  const pct = spendingBaseline.amount > 0
    ? Math.min(100, Math.round((summary.totalExpenses / spendingBaseline.amount) * 100))
    : 0;
  const delta = prevTotal > 0 ? summary.totalExpenses - prevTotal : null;

  const salaryTx = transactions.find((tx) => tx.type === "income");
  const nextPaycheck = salaryTx
    ? (() => {
        const d = new Date(salaryTx.date);
        const nxt = new Date(d.getFullYear(), d.getMonth() + 1, d.getDate());
        const daysUntil = Math.max(
          0,
          Math.ceil((nxt.getTime() - Date.now()) / 86_400_000)
        );
        const parts = nxt
          .toLocaleDateString("en-IN", { day: "numeric", month: "short" })
          .split(" ");
        return { day: parts[0], mon: parts[1], amount: salaryTx.amount, daysUntil };
      })()
    : null;

  const subTxs = recurringTxs.filter((t) => SUBSCRIPTION_CATEGORIES.has(t.category));
  const subTotal = subTxs.reduce((s, t) => s + Math.abs(t.amount), 0);
  const incomePmts = transactions.filter((t) => t.type === "income").length;

  type Card = { badge: string; metric: string; description: string };
  const forYouCards: Card[] = [
    topCategory && {
      badge: "Spending",
      metric: `₹${fmt(topCategory.total)}`,
      description: `${topCategory.percentage}% of spending on ${topCategory.category}`,
    },
    {
      badge: "Budget",
      metric: remaining >= 0 ? `₹${fmt(remaining)}` : `₹${fmt(Math.abs(remaining))} over`,
      description: remaining >= 0
        ? `Left vs your ₹${fmt(spendingBaseline.amount)} typical month`
        : `Over your ₹${fmt(spendingBaseline.amount)} typical month`,
    },
    {
      badge: "Income",
      metric: `₹${fmt(summary.totalIncome)}`,
      description: `Earned in ${curLabel} across ${incomePmts} payment${incomePmts !== 1 ? "s" : ""}`,
    },
    subTotal > 0 && {
      badge: "Insight",
      metric: `₹${fmt(subTotal)}/mo`,
      description: `In ${subTxs.length} active subscription${subTxs.length !== 1 ? "s" : ""}`,
    },
  ].filter((c): c is Card => Boolean(c));

  const questionOfDay = topCategory
    ? `How does my ${topCategory.category.toLowerCase()} spending compare to last month?`
    : "What are my top spending categories this month?";

  // Group transactions by date label for Transactions tab
  const txsByDate = allTxsSorted.reduce<Record<string, typeof allTxsSorted>>((acc, tx) => {
    const key = fmtDate(tx.date);
    if (!acc[key]) acc[key] = [];
    acc[key].push(tx);
    return acc;
  }, {});

  // Group recurring by category for Recurring tab
  const recurringByCategory = allRecurringTxs.reduce<Record<string, typeof allRecurringTxs>>((acc, tx) => {
    if (!acc[tx.category]) acc[tx.category] = [];
    acc[tx.category].push(tx);
    return acc;
  }, {});
  const recurringTotal = allRecurringTxs.reduce((s, t) => s + Math.abs(t.amount), 0);

  const largestExpenses = [...transactions]
    .filter((tx) => tx.type === "expense")
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const merchantDetailsMap = new Map<string, { count: number; category: string }>();
  transactions
    .filter((tx) => tx.type === "expense")
    .forEach((tx) => {
      const existing = merchantDetailsMap.get(tx.merchant);
      if (existing) {
        existing.count++;
      } else {
        merchantDetailsMap.set(tx.merchant, { count: 1, category: tx.category });
      }
    });
  const topMerchants = [...merchantDetailsMap.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 3)
    .map(([name, { count, category }]) => ({ name, count, category }));

  const incomeSources = transactions
    .filter((tx) => tx.type === "income")
    .sort((a, b) => b.amount - a.amount)
    .map((tx) => ({ merchant: tx.merchant, amount: tx.amount }));

  const cashFlowMax = Math.max(summary.totalIncome, summary.totalExpenses);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F6F5F3]">

      {/* Header */}
      <header className="shrink-0 bg-white px-4 pt-6 pb-0 sm:px-8">
        <h1 className="font-jakarta text-[28px] font-bold leading-none tracking-tight text-foreground">
          Spending
        </h1>
        <div className="mt-4 h-px bg-border" />
      </header>

      <div className="mt-4 flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">

        {/* Main */}
        <main className="min-w-0 flex-1 lg:overflow-y-auto">
          <div className="space-y-6 px-4 pb-7 sm:px-8">

            <Suspense fallback={<div className="h-8" />}>
              <PillTabBar tabs={SPENDINGS_TABS} active={activeTab} />
            </Suspense>

            {/* ── OVERVIEW ── */}
            {activeTab === "Overview" && (
              <>
                {/* Hero chart */}
                <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                  <div className="px-5 pt-5">
                    <div className="flex items-center justify-between">
                      <CardLabel>Spent this month</CardLabel>
                      <div className="flex items-center gap-2">
                        <p className="text-[12px] text-muted-foreground">Compare with:</p>
                        <MonthSelect current={compareMonth} months={monthOptions} />
                      </div>
                    </div>
                    <div className="mt-3">
                      <p className="text-[12px] text-muted-foreground">Expenses</p>
                      <p className="mt-0.5 font-jakarta text-[38px] font-bold leading-none tracking-tight">
                        <span className="font-sans">₹</span>{fmt(summary.totalExpenses)}
                      </p>
                      {delta !== null && (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {delta > 0 ? "↑" : "↓"} ₹{fmt(Math.abs(delta))} vs {prevLabel}
                        </p>
                      )}
                      <div className="mt-2 flex items-center gap-4 text-[12px] text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <span className="size-2.5 rounded-full bg-[#FE4800]" />
                          {curLabel}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span
                            className="size-2.5 rounded-full border border-muted-foreground/40"
                            style={{ background: "oklch(0.82 0 0)" }}
                          />
                          {prevLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <CumulativeSpendingChart
                      data={chartData}
                      budget={spendingBaseline.amount}
                      currentLabel={curLabel}
                      previousLabel={prevLabel}
                    />
                  </div>
                  <div className="px-5 pt-3 pb-4">
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-[10px] text-muted-foreground">{pct}% of your ₹{fmt(spendingBaseline.amount)} typical month</p>
                      <p className={`text-[10px] font-medium ${remaining >= 0 ? "text-emerald-600" : "text-rose-500"}`}>
                        {remaining >= 0 ? "+" : "−"}₹{fmt(Math.abs(remaining))} {remaining >= 0 ? "left" : "over"}
                      </p>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-[#FE4800]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Two panels */}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                    <div className="px-4 pt-4 pb-3">
                      <CardLabel variant="card">Latest Transactions</CardLabel>
                    </div>
                    {recentExpenses.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-8 text-center">
                        <p className="text-[22px]">🧾</p>
                        <p className="text-[12px] font-medium text-foreground">No expenses yet</p>
                        <p className="text-[11px] text-muted-foreground">Transactions you add will appear here.</p>
                      </div>
                    ) : (
                      recentExpenses.map((tx) => (
                        <TransactionItem
                          key={tx.id}
                          tx={tx}
                          subtitle={fmtDate(tx.date)}
                          recurring={recurringMerchantNames.has(tx.merchant)}
                        />
                      ))
                    )}
                  </div>

                  <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                    <div className="px-4 pt-4 pb-3">
                      <CardLabel variant="card">Recurring Transactions</CardLabel>
                    </div>
                    {recurringWithHistory.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-8 text-center">
                        <p className="text-[22px]">🔁</p>
                        <p className="text-[12px] font-medium text-foreground">No recurring bills</p>
                        <p className="text-[11px] text-muted-foreground">Subscriptions and fixed bills will show here.</p>
                      </div>
                    ) : (
                      recurringWithHistory.map(({ tx, daysUntil, history }) => (
                        <MerchantDetailItem
                          key={tx.id}
                          tx={tx}
                          subtitle={dueLabel(daysUntil)}
                          history={history}
                        />
                      ))
                    )}
                  </div>
                </div>

                {/* For You strip */}
                <ForYouStrip
                  cards={forYouCards}
                  trend={monthlyHistory.slice(-12).map((p) => ({ label: p.label, value: p.expenses }))}
                />
              </>
            )}

            {/* ── BREAKDOWN ── */}
            {activeTab === "Breakdown" && (
              <>
                {/* ── TIME PERIOD ── */}
                <BreakdownTimePeriod data={monthlyHistory} weekly={weeklyHistory} currentMonth={month} />

                {/* ── CATEGORY BREAKDOWN + CASH FLOW ── */}
                <div className="grid grid-cols-3 gap-4 items-start">

                  {/* Category Breakdown — 2/3 */}
                  <div className="col-span-2 rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                    <div className="flex items-center justify-between px-6 pt-5 pb-0">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                        Category Breakdown
                      </p>
                    </div>
                    <CategoryBreakdownSection
                      categories={expenseCategories}
                      prevCategories={prevCategoryData}
                      totalExpenses={summary.totalExpenses}
                      totalIncome={summary.totalIncome}
                      budget={spendingBaseline.amount}
                      incomeSources={incomeSources}
                    />
                  </div>

                  {/* Right column — 1/3, stacked cards */}
                  <div className="col-span-1 flex flex-col gap-4">

                    {/* Cash Flow card — click Income or Expenses to drill into detail */}
                    <CashFlowCard
                      summary={summary}
                      monthlyHistory={monthlyHistory}
                      transactions={transactions}
                      currentMonth={month}
                    />

                    {/* Largest Transactions + Most Frequent card */}
                    <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                      <div className="px-5 py-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                          Largest Transactions
                        </p>
                      </div>
                      {largestExpenses.map((tx) => {
                        const color = DONUT_COLORS[tx.category] ?? DONUT_COLORS.Other;
                        return (
                          <div
                            key={tx.id}
                            className="flex items-center gap-3 border-t border-border/30 px-5 py-3 hover:bg-muted/30 transition-colors"
                          >
                            <div
                              className="size-8 shrink-0 rounded-lg flex items-center justify-center text-[14px]"
                              style={{ background: color + "25" }}
                            >
                              {CATEGORY_ICONS[tx.category] ?? "📦"}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[12px] font-medium text-foreground">{tx.merchant}</p>
                              <p className="text-[10px] text-muted-foreground">{fmtDate(tx.date)}</p>
                            </div>
                            <span className="tabular-nums text-[12px] font-semibold text-foreground shrink-0">
                              ₹{fmt(tx.amount)}
                            </span>
                          </div>
                        );
                      })}

                      <div className="border-t border-border/50">
                        <div className="px-5 py-3.5">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                            Most Frequent Expenses
                          </p>
                        </div>
                        <div className="grid grid-cols-3 gap-2 px-5 pb-5">
                          {topMerchants.map((m) => {
                            const color = DONUT_COLORS[m.category] ?? DONUT_COLORS.Other;
                            return (
                              <div key={m.name} className="flex flex-col items-center text-center gap-1.5">
                                <div
                                  className="size-10 rounded-full flex items-center justify-center text-[18px]"
                                  style={{ background: color + "25" }}
                                >
                                  {CATEGORY_ICONS[m.category] ?? "📦"}
                                </div>
                                <p className="text-[12px] font-bold text-foreground">{m.count}×</p>
                                <p className="text-[10px] text-muted-foreground leading-tight break-words w-full">
                                  {m.name}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                  </div>
                </div>
              </>
            )}

            {/* ── RECURRING ── */}
            {activeTab === "Recurring" && (
              <>
                <div className="rounded-2xl border border-border bg-card shadow-sm px-5 py-4">
                  <p className="text-[11px] font-medium text-muted-foreground">Total recurring spend — {curLabel}</p>
                  <p className="mt-1.5 font-jakarta text-[32px] font-bold leading-none tracking-tight">
                    <span className="font-sans">₹</span>{fmt(recurringTotal)}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {allRecurringTxs.length} fixed payment{allRecurringTxs.length !== 1 ? "s" : ""} across {Object.keys(recurringByCategory).length} categories
                  </p>
                </div>

                {Object.entries(recurringByCategory).map(([cat, txs]) => {
                  const catTotal = txs.reduce((s, t) => s + Math.abs(t.amount), 0);
                  return (
                    <div key={cat} className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                      <div className="flex items-center justify-between px-5 pt-4 pb-3">
                        <CardLabel variant="card">{cat}</CardLabel>
                        <p className="text-[12px] font-semibold tabular-nums text-muted-foreground">₹{fmt(catTotal)}/mo</p>
                      </div>
                      {txs.map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between border-t border-border/50 px-4 py-2.5 transition-colors hover:bg-muted/30"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <MerchantIcon icon={tx.icon} category={tx.category} />
                            <div className="min-w-0">
                              <p className="truncate text-[12px] font-medium text-foreground">{tx.merchant}</p>
                              <p className="text-[11px] text-muted-foreground">{fmtDate(tx.date)}</p>
                            </div>
                          </div>
                          <span className="ml-2 shrink-0 tabular-nums text-[12px] font-medium text-muted-foreground">
                            −₹{fmt(Math.abs(tx.amount))}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })}

                {allRecurringTxs.length === 0 && (
                  <div className="rounded-2xl border border-border bg-card shadow-sm flex flex-col items-center justify-center gap-1.5 py-12 text-center">
                    <p className="text-[24px]">🔁</p>
                    <p className="text-[13px] font-medium text-foreground">No recurring bills this month</p>
                    <p className="text-[12px] text-muted-foreground">Subscriptions, EMIs, and fixed bills will appear here.</p>
                  </div>
                )}
              </>
            )}

            {/* ── TRANSACTIONS ── */}
            {activeTab === "Transactions" && (
              <>
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-medium text-muted-foreground">
                    {allTxsSorted.length} transactions in {curLabel}
                  </p>
                  <div className="flex items-center gap-2">
                    <p className="text-[12px] text-muted-foreground">Compare with:</p>
                    <MonthSelect current={compareMonth} months={monthOptions} />
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                  {allTxsSorted.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-1.5 py-12 text-center">
                      <p className="text-[24px]">📭</p>
                      <p className="text-[13px] font-medium text-foreground">No transactions this month</p>
                    </div>
                  ) : (
                    Object.entries(txsByDate).map(([dateLabel, txs]) => (
                      <div key={dateLabel}>
                        <div className="px-5 py-2 bg-muted/30 border-b border-border/50">
                          <p className="text-[11px] font-semibold text-muted-foreground">{dateLabel}</p>
                        </div>
                        {txs.map((tx) => (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between border-b border-border/30 px-4 py-2.5 last:border-0 transition-colors hover:bg-muted/30"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <MerchantIcon icon={tx.icon} category={tx.category} />
                              <div className="min-w-0">
                                <p className="truncate text-[12px] font-medium text-foreground">{tx.merchant}</p>
                                <p className="text-[11px] text-muted-foreground">{tx.category}</p>
                              </div>
                            </div>
                            <span className={`ml-2 shrink-0 tabular-nums text-[12px] font-medium ${tx.type === "income" ? "text-emerald-600" : "text-muted-foreground"}`}>
                              {tx.type === "income" ? "+" : "−"}₹{fmt(Math.abs(tx.amount))}
                            </span>
                          </div>
                        ))}
                      </div>
                    ))
                  )}
                </div>
              </>
            )}

          </div>
        </main>

        {/* Aside — hidden on Breakdown tab */}
        {activeTab !== "Breakdown" && (
          <aside className="flex w-full flex-col gap-4 bg-[#F6F5F3] px-4 pb-5 lg:w-[272px] lg:shrink-0 lg:overflow-y-auto lg:pt-[68px]">

            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-4 pt-4">
                <CardLabel>Income this month</CardLabel>
                <p className="mt-2 font-jakarta text-[28px] font-bold leading-none tracking-tight">
                  <span className="font-sans">₹</span>{fmt(summary.totalIncome)}
                </p>
              </div>
              {nextPaycheck && (
                <div className="px-4 pb-4 mt-3">
                  <p className="mb-1.5 text-[11px] text-muted-foreground">Next paycheck</p>
                  <div className="flex overflow-hidden rounded-xl border border-border">
                    <div className="bg-[#FE4800] px-3 py-2.5 text-center text-white">
                      <p className="font-jakarta text-[17px] font-bold leading-none">{nextPaycheck.day}</p>
                      <p className="mt-0.5 text-[10px] font-medium opacity-80">{nextPaycheck.mon}</p>
                    </div>
                    <div className="flex flex-1 flex-col justify-center px-3 py-2">
                      <p className="font-jakarta text-[14px] font-bold leading-none">
                        <span className="font-sans">₹</span>{fmt(nextPaycheck.amount)}
                      </p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        in {nextPaycheck.daysUntil} {nextPaycheck.daysUntil === 1 ? "day" : "days"}
                      </p>
                    </div>
                  </div>
                </div>
              )}
              {!nextPaycheck && <div className="pb-4" />}
            </div>

            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-4 pt-4 pb-4">
                <CardLabel>Question of the Day</CardLabel>
                <p className="mt-2.5 text-[13px] font-semibold leading-snug text-foreground">
                  {questionOfDay}
                </p>
                <Link
                  href={`/advisor?q=${encodeURIComponent(questionOfDay)}`}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-border py-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Sparkles className="size-3.5 text-[#FE4800]" />
                  Ask WAILTH AI
                </Link>
              </div>
            </div>

            <div className="flex-1 rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-4 pt-4">
                <CardLabel>Category breakdown</CardLabel>
              </div>
              <div className="px-4 pb-4">
                <CategoryDonutChart
                  categories={expenseCategories}
                  totalExpenses={summary.totalExpenses}
                  budget={spendingBaseline.amount}
                />
              </div>
            </div>

          </aside>
        )}

      </div>
    </div>
  );
}
