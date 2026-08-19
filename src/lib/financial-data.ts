/**
 * Unified financial data service.
 * Powered by whichever BankProvider is active (mock → Finvu → live AA).
 * All UI code imports from here. Switching BANK_PROVIDER never touches the UI.
 */

import { cache } from "react";
import { fetchAccountData } from "./aa/client";
import type { AccountData, AATransaction } from "./aa/types";
import { CATEGORY_ICONS, TRANSFER_CATEGORIES } from "./transaction-categories";

// ─── Types (identical shape to transactions.ts so pages need zero changes) ────

export interface TransactionRow {
  id: string;
  date: Date;
  merchant: string;
  category: string;
  type: "income" | "expense";
  amount: number;
  icon: string | null;
  account: { name: string } | null;
}

export interface TransactionSummary {
  totalIncome: number;
  totalExpenses: number;
  net: number;
}

// ─── Categorisation ────────────────────────────────────────────────────────────

function categorize(narration: string, mode: string): string {
  const n = narration.toLowerCase();
  const m = mode.toLowerCase();

  // Income
  if ((n.startsWith("neft/") && n.includes("infbpo")) || n.includes("salary")) return "Income";
  if (n.includes("bonus") && n.includes("infbpo")) return "Income";
  if (n.includes("fd int") || n.includes("interest cr") || n.includes("fixed deposit int")) return "Income";
  if (m === "dividend" || n.startsWith("dividend/")) return "Income";
  if (n.includes("payback") && n.includes("received")) return "Income";

  // Savings & investments — SIP, equity, ELSS, MF, EPF, RD → treated as transfers
  if (m === "sip" || n.startsWith("sip/")) return "Savings transfer";
  if (m === "equity" || m === "mf" || n.startsWith("buy/")) return "Savings transfer";
  if (n.includes("axismf") || n.includes("elss") || n.includes("tax saver fund")) return "Savings transfer";
  if ((n.includes("nippon") || n.includes("mirae")) && n.includes("amc")) return "Savings transfer";
  if (n.includes(".amc@")) return "Savings transfer";
  if (n.startsWith("epf") || m === "epf") return "Savings transfer";
  if (n.includes("zerodha") || n.includes("funds transfer to trading")) return "Savings transfer";
  if (n.includes("recurring deposit") || n.includes("/rd/") || n.includes("rd instal")) return "Savings transfer";

  // Financial — insurance premiums, EMIs, loans
  if (n.startsWith("nach/lic") || (n.includes("nach") && n.includes("premium"))) return "Financial";
  if (n.includes("insurance premium") || n.includes("lic policy")) return "Financial";
  if (n.startsWith("emi/") || (n.includes("emi") && n.includes("bajaj"))) return "Financial";
  if (n.includes("home loan") || n.includes("housing loan")) return "Financial";

  // Taxes
  if (n.includes("income tax") || n.includes("advance tax") || n.includes("tds") || n.includes("gst pmt")) return "Taxes";

  // Household — rent + utilities (electricity, water, gas, recharge)
  if (n.includes("/rent/") || n.includes("rent")) return "Household";
  if (n.includes("jioprepaid") || n.includes("airtel prepaid") || n.includes("recharge")) return "Household";
  if (n.includes("bescom") || n.includes("electricity")) return "Household";
  if (n.includes("bwssb") || n.includes("water bill")) return "Household";
  if (n.includes("gas bill") || n.includes("piped gas")) return "Household";

  // Streaming subscriptions → Entertainment
  if (n.includes("netflix") || n.includes("hotstar") || n.includes("prime video")) return "Entertainment";
  if (n.includes("spotify") || n.includes("youtube premium") || n.includes("google one")) return "Entertainment";
  if (n.includes("subscription") && !n.includes("electricity")) return "Entertainment";

  // Auto & transport
  if (n.includes("hpclfuel") || n.includes("/fuel") || n.includes("petrol") || n.includes("iocl@")) return "Auto & transport";
  if (n.includes("ola@") || n.includes("uber@") || n.includes("rapido") || n.includes("ride booking")) return "Auto & transport";
  if (n.includes("metro") || n.includes("irctc") || n.includes("bmtc")) return "Auto & transport";

  // Drinks & dining (incl. coffee shops & fast food)
  if (n.includes("starbucks") || n.includes("cafe coffee") || n.includes("coffee")) return "Drinks & dining";
  if (n.includes("mcdonald") || n.includes("kfc") || n.includes("domino") || n.includes("burger") || n.includes("pizza")) return "Drinks & dining";
  if (n.includes("swiggy@") || n.includes("zomato@")) return "Drinks & dining";
  if (n.includes("barbeque nation") || n.includes("social/") || n.includes("dineout")) return "Drinks & dining";
  if (n.includes("christmas dinner") || n.includes("valentines") || n.includes("hamper")) return "Drinks & dining";

  // Groceries
  if (n.includes("bigbasket") || n.includes("zepto@") || n.includes("blinkit") || n.includes("instamart")) return "Groceries";
  if (n.includes("grocery") || n.includes("supermarket")) return "Groceries";

  // Healthcare
  if (n.includes("apollo") || n.includes("pharmacy") || n.includes("hospital")) return "Healthcare";
  if (n.includes("medplus") || n.includes("netmeds") || n.includes("1mg") || n.includes("clinic")) return "Healthcare";

  // Personal care
  if (n.includes("nykaa") || n.includes("salon") || n.includes("spa") || n.includes("barber") || n.includes("grooming")) return "Personal care";

  // Childcare & education
  if (n.includes("school") || n.includes("tuition") || n.includes("college") || n.includes("byju") || n.includes("unacademy") || n.includes("education")) return "Childcare & education";

  // Shopping
  if (n.includes("amazon@") || n.includes("amazon.in")) return "Shopping";
  if (n.includes("flipkart") || n.includes("myntra") || n.includes("meesho")) return "Shopping";
  if (n.includes("croma") || n.includes("decathlon") || n.includes("zara/") || n.includes("tanishq") || n.includes("samsung authorised")) return "Shopping";
  if (n.includes("diwali") && (n.includes("gift") || n.includes("shopping"))) return "Shopping";

  // Travel & vacation
  if (n.includes("makemytrip") || n.includes("goibibo") || n.includes("flight") || n.includes("treebo") || n.includes("oyo")) return "Travel & vacation";

  // Movies / events → Entertainment
  if (n.includes("bookmyshow") || n.includes("pvr") || n.includes("inox")) return "Entertainment";
  if (n.includes("event") || n.includes("concert")) return "Entertainment";

  // ATM cash withdrawal → transfer (not counted as spending)
  if (n.includes("atm wdl") || n.includes("atm wd/") || n.startsWith("atm wd")) return "Transfer";

  // CC payment — internal, skip
  if (n.includes("payment received") && n.includes("thank you")) return "_skip";

  return "Other";
}

function extractMerchant(narration: string): string {
  const n = narration;

  if (n.startsWith("NEFT/") && n.includes("INFBPO")) {
    return n.includes("BONUS") ? "Infosys Bonus" : "Salary – Infosys";
  }
  if (n.startsWith("NEFT/") && (n.includes("FD INT") || n.includes("INTEREST CR"))) {
    return "FD Interest – ICICI";
  }
  if (n.startsWith("SIP/NIPPON")) return "Nippon Nifty 50 SIP";
  if (n.startsWith("SIP/MIRAE")) return "Mirae Large & Midcap SIP";
  if (n.startsWith("SIP/")) return n.split("/")[1]?.split(" DIRECT")[0] ?? "SIP";
  if (n.startsWith("BUY/")) {
    const parts = n.split("/");
    return `${parts[1] ?? "Equity"} (NSE)`;
  }
  if (n.includes("ELSS") || n.includes("TAX SAVER")) return "Axis ELSS Tax Saver";
  if (n.startsWith("EPF")) return "EPF Contribution";
  if (n.startsWith("NACH/LIC")) return "LIC Premium";
  if (n.startsWith("NACH/")) return n.split("/")[1] ?? "Auto Debit";
  if (n.startsWith("EMI/")) {
    const parts = n.split("/");
    const label = parts[1]?.split(" ").slice(0, 4).join(" ") ?? "EMI";
    return `EMI – ${label}`;
  }
  if (n.startsWith("ATM WDL/") || n.toLowerCase().startsWith("atm wd")) return "ATM Withdrawal";
  if (n.startsWith("DIVIDEND/")) return `Dividend – ${n.split("/")[1] ?? ""}`;
  if (n.startsWith("FD INT CR/")) return "FD Interest";
  if (n.includes("PAYMENT RECEIVED")) return "CC Payment";

  if (n.startsWith("UPI/")) {
    const rest = n.slice(4);
    // Phone number transfer: UPI/9999999999/Name/...
    if (/^\d{10}\//.test(rest)) {
      const parts = rest.split("/");
      return parts[1] ?? "UPI Transfer";
    }
    const vpa = rest.split("/")[0] ?? "";
    const handle = vpa.split("@")[0];
    const MERCHANT_MAP: Record<string, string> = {
      "NETFLIX.COM": "Netflix",
      "SPOTIFY": "Spotify",
      "JIOPREPAID": "Jio Recharge",
      "GOOGLEPAY": "YouTube Premium",
      "NIPPON.AMC": "Nippon SIP",
      "MIRAE.AMC": "Mirae SIP",
      "AXISMF": "Axis MF",
      "SWIGGY": "Swiggy",
      "ZOMATO": "Zomato",
      "BIGBASKET": "BigBasket",
      "ZEPTO": "Zepto",
      "BLINKIT": "Blinkit",
      "BESCOM": "BESCOM",
      "BWSSB": "BWSSB",
      "HPCLFUEL": "HP Fuel",
      "IOCL": "IOCL Fuel",
      "OLA": "OLA",
      "UBER": "Uber",
      "AMAZON": "Amazon",
      "APOLLO247": "Apollo 247",
      "BOOKMYSHOW": "BookMyShow",
      "MYNTRA": "Myntra",
    };
    const key = handle.toUpperCase();
    if (MERCHANT_MAP[key]) return MERCHANT_MAP[key];
    // Humanize VPA handle
    return handle
      .replace(/\.com$/i, "")
      .replace(/_/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .trim();
  }

  // Raw POS (Axis CC narrations like "STARBUCKS/HSR LAYOUT BENGALURU")
  const slash = n.indexOf("/");
  if (slash > 0) return n.slice(0, slash).replace(/BENGALURU/g, "").trim();
  return n.slice(0, 32).trim();
}

// ─── Data loading (cached per server request) ─────────────────────────────────

const CONSENT_ID = "mock_consent_sandbox_001";

/** Cached per-request account fetch — calls the active BankProvider once. */
const loadAccounts = cache(async (): Promise<AccountData[]> => {
  return fetchAccountData(CONSENT_ID);
});

// Only these account types feed the spending/income analysis.
// Zerodha (EQUITIES), EPF (NPS), and ICICI FD (TERM_DEPOSIT) are
// investment-side and shown only in net worth.
const TRANSACTIONAL_FI_TYPES = new Set(["DEPOSIT", "CREDIT_CARD"]);


// ─── Normalisation ─────────────────────────────────────────────────────────────

function toRow(raw: AATransaction, acc: AccountData): TransactionRow | null {
  // Skip investment/savings accounts from expense analysis
  if (!TRANSACTIONAL_FI_TYPES.has(acc.fiType)) return null;

  const cat = categorize(raw.narration, raw.mode ?? "");

  // Skip internal CC payment credits
  if (cat === "_skip") return null;

  const isIncome = cat === "Income" && raw.type === "CREDIT";
  const type: "income" | "expense" = isIncome ? "income" : "expense";

  return {
    id: raw.id,
    date: new Date(raw.date),
    merchant: extractMerchant(raw.narration),
    category: cat,
    type,
    amount: Math.abs(raw.amount),
    icon: CATEGORY_ICONS[cat] ?? "📦",
    account: acc.bankName ? { name: acc.bankName } : null,
  };
}

function parseMonth(month: string): [Date, Date] {
  const [year, m] = month.split("-").map(Number);
  return [new Date(year, m - 1, 1), new Date(year, m, 1)];
}

/**
 * Net change in one account's balance during `monthKey`, from its own rows.
 *
 * The sign convention differs by account type and the distinction matters:
 * on a bank or card account a DEBIT is money leaving, but on a demat, PF or
 * deposit account the feed reports movements INTO the holding, so a DEBIT (a
 * buy, an instalment) increases what the account is worth. Getting this
 * backwards would make investing look like spending.
 */
function monthlyFlow(acc: AccountData, monthKey: string): number {
  const transactional = TRANSACTIONAL_FI_TYPES.has(acc.fiType);
  // Same local-time bucketing as monthRows(), so a transaction near a month
  // boundary lands in the same month here as it does in the spending figures.
  const [from, to] = parseMonth(monthKey);

  return acc.transactions.reduce((sum, t) => {
    const d = new Date(t.date);
    if (d < from || d >= to) return sum;
    const credit = t.type === "CREDIT";
    if (transactional) return sum + (credit ? t.amount : -t.amount);
    return sum + t.amount; // buys, contributions and interest all add value
  }, 0);
}

async function monthRows(month: string): Promise<TransactionRow[]> {
  const accounts = await loadAccounts();
  const [from, to] = parseMonth(month);
  const rows: TransactionRow[] = [];

  for (const acc of accounts) {
    for (const raw of acc.transactions) {
      const d = new Date(raw.date);
      if (d < from || d >= to) continue;
      const row = toRow(raw, acc);
      if (row) rows.push(row);
    }
  }

  return rows.sort((a, b) => b.date.getTime() - a.date.getTime());
}

// ─── Public API — same signatures as transactions.ts ──────────────────────────

export async function getTransactions(
  _userId: string,
  opts?: { search?: string; category?: string; month?: string },
): Promise<TransactionRow[]> {
  let rows = await monthRows(opts?.month ?? currentMonth());

  if (opts?.category) rows = rows.filter((r) => r.category === opts.category);
  if (opts?.search) {
    const q = opts.search.toLowerCase();
    rows = rows.filter((r) => r.merchant.toLowerCase().includes(q));
  }

  return rows;
}

export async function getTransactionSummary(
  _userId: string,
  month: string,
): Promise<TransactionSummary> {
  const rows = await monthRows(month);
  let totalIncome = 0;
  let totalExpenses = 0;

  for (const r of rows) {
    if (r.type === "income") {
      totalIncome += r.amount;
    } else if (!TRANSFER_CATEGORIES.has(r.category)) {
      // Transfers (SIPs, RD, ATM, card payments) leave the account but aren't "spending"
      totalExpenses += r.amount;
    }
  }

  return { totalIncome, totalExpenses, net: totalIncome - totalExpenses };
}

export async function getSpendingByDay(
  _userId: string,
  month: string,
): Promise<{ day: number; amount: number }[]> {
  const [year, m] = month.split("-").map(Number);
  const daysInMonth = new Date(year, m, 0).getDate();
  const rows = await monthRows(month);
  const dayMap = new Map<number, number>();

  for (const r of rows) {
    if (r.type === "expense" && !TRANSFER_CATEGORIES.has(r.category)) {
      const day = r.date.getDate();
      dayMap.set(day, (dayMap.get(day) ?? 0) + r.amount);
    }
  }

  let cumulative = 0;
  return Array.from({ length: daysInMonth }, (_, i) => {
    cumulative += dayMap.get(i + 1) ?? 0;
    return { day: i + 1, amount: cumulative };
  });
}

export async function getSpendingByCategory(
  _userId: string,
  month: string,
): Promise<{ category: string; total: number; percentage: number }[]> {
  const rows = await monthRows(month);
  const map = new Map<string, number>();
  let total = 0;

  for (const r of rows) {
    if (r.type === "expense" && !TRANSFER_CATEGORIES.has(r.category)) {
      map.set(r.category, (map.get(r.category) ?? 0) + r.amount);
      total += r.amount;
    }
  }

  return Array.from(map.entries())
    .map(([category, t]) => ({
      category,
      total: t,
      percentage: total > 0 ? Math.round((t / total) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

// ─── Extended API ─────────────────────────────────────────────────────────────

export interface AccountSummary {
  id: string;
  name: string;
  fiType: string;
  balance: number;
  maskedNumber: string;
}

export async function getAccountSummaries(): Promise<AccountSummary[]> {
  const accounts = await loadAccounts();
  return accounts.map((a) => ({
    id: a.accountId,
    name: a.bankName ?? a.accountId,
    fiType: a.fiType,
    balance: a.balance ?? 0,
    maskedNumber: a.maskedAccountNumber,
  }));
}

export async function getNetWorth(): Promise<number> {
  const accounts = await loadAccounts();
  return accounts.reduce((sum, a) => sum + (a.balance ?? 0), 0);
}

/**
 * Net worth month by month, reconstructed from real account flows.
 *
 * The AA feed reports a current balance per account plus every transaction, but
 * no balance history — so we walk backwards from today's reported balances,
 * undoing each month's net movement. Every point is therefore derived, not
 * estimated.
 *
 * One documented limitation: market-linked holdings appreciate, and that
 * appreciation is not a transaction, so walking back through the demat account
 * removes only the money paid in. Historical points value that sleeve at cost
 * basis — the same reason the portfolio page refuses a per-holding P&L figure.
 * The newest point is always the live reported total, so the chart and the
 * headline never disagree.
 */
export async function getNetWorthHistory(): Promise<
  { month: string; label: string; value: number }[]
> {
  const accounts = await loadAccounts();
  const now = new Date();

  const months: { key: string; label: string }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
    });
  }

  const flows = months.map(({ key }) =>
    accounts.reduce((sum, acc) => sum + monthlyFlow(acc, key), 0),
  );

  const values: number[] = new Array(months.length);
  values[months.length - 1] = accounts.reduce((sum, a) => sum + (a.balance ?? 0), 0);
  for (let i = months.length - 2; i >= 0; i--) {
    values[i] = values[i + 1] - flows[i + 1];
  }

  return months.map((m, i) => ({ ...m, month: m.key, value: Math.round(values[i]) }));
}

export async function getMonthlyHistory(n: number): Promise<{
  month: string;
  label: string;
  income: number;
  expenses: number;
}[]> {
  const cur = currentMonth();
  const months: string[] = [];
  let m = cur;
  for (let i = 0; i < n; i++) {
    months.unshift(m);
    m = prevMonth(m);
  }

  const summaries = await Promise.all(
    months.map((mo) => getTransactionSummary("", mo))
  );

  return months.map((mo, i) => {
    const [y, mn] = mo.split("-").map(Number);
    const label = new Date(y, mn - 1, 1).toLocaleDateString("en-IN", {
      month: "short",
      year: "2-digit",
    });
    return {
      month: mo,
      label,
      income: summaries[i].totalIncome,
      expenses: summaries[i].totalExpenses,
    };
  });
}

/**
 * Income and expenses bucketed into real calendar weeks (1-7, 8-14, 15-21,
 * 22-end) across the last `n` months.
 *
 * The Breakdown tab used to derive its Weekly view by dividing each month by
 * four, which rendered four identical bars under real date-range labels. Only
 * the server has transaction-level data, so the buckets are built here.
 */
export async function getWeeklyHistory(n: number): Promise<{
  month: string;
  label: string;
  income: number;
  expenses: number;
}[]> {
  const cur = currentMonth();
  const months: string[] = [];
  let m = cur;
  for (let i = 0; i < n; i++) {
    months.unshift(m);
    m = prevMonth(m);
  }

  const perMonth = await Promise.all(months.map((mo) => monthRows(mo)));
  const out: { month: string; label: string; income: number; expenses: number }[] = [];

  months.forEach((mo, idx) => {
    const [y, mm] = mo.split("-").map(Number);
    const monLabel = new Date(y, mm - 1, 1).toLocaleDateString("en-IN", { month: "short" });
    const lastDay = new Date(y, mm, 0).getDate();
    const starts = [1, 8, 15, 22];
    const ends = [7, 14, 21, lastDay];

    for (let w = 0; w < 4; w++) {
      let income = 0;
      let expenses = 0;
      for (const r of perMonth[idx]) {
        const day = r.date.getDate();
        if (day < starts[w] || day > ends[w]) continue;
        if (TRANSFER_CATEGORIES.has(r.category)) continue;
        if (r.type === "income") income += r.amount;
        else expenses += r.amount;
      }
      out.push({
        month: `${mo}-W${w + 1}`,
        label: `${starts[w]} ${monLabel}-${ends[w]} ${monLabel}`,
        income: Math.round(income),
        expenses: Math.round(expenses),
      });
    }
  });

  return out;
}

export interface RecurringMerchant {
  merchant: string;
  category: string;
  icon: string | null;
  /** Months (YYYY-MM) this merchant was charged, oldest first. */
  months: string[];
  /** Typical amount — median of observed charges, so one outlier can't skew it. */
  typicalAmount: number;
  /** Usual day of month, from the most recent charges. */
  dayOfMonth: number;
  lastSeen: Date;
  /**
   * Spread of the observed amounts (0 = identical every month). Subscriptions
   * and EMIs sit near 0; food delivery is high even though it recurs.
   */
  amountVariation: number;
  /**
   * A fixed-amount commitment — safe to describe as a bill with a due date.
   * Variable recurring spend still counts as recurring, but predicting its next
   * charge to the day would be invented.
   */
  isBill: boolean;
}

/**
 * Merchants that genuinely recur: charged in at least `minMonths` distinct
 * months, in a run that includes recent activity.
 *
 * This replaces a category allowlist which treated every Household, Financial
 * or Entertainment expense as recurring — so a one-off electricity top-up was
 * labelled "Monthly", with a due date invented from its day-of-month.
 */
export async function getRecurringMerchants(
  minMonths = 3,
  lookbackMonths = 12,
): Promise<RecurringMerchant[]> {
  const months: string[] = [];
  let m = currentMonth();
  for (let i = 0; i < lookbackMonths; i++) {
    months.unshift(m);
    m = prevMonth(m);
  }

  const perMonth = await Promise.all(months.map((mo) => monthRows(mo)));

  const byMerchant = new Map<
    string,
    { rows: TransactionRow[]; months: Set<string> }
  >();

  perMonth.forEach((rows, i) => {
    for (const r of rows) {
      if (r.type !== "expense") continue;
      if (TRANSFER_CATEGORIES.has(r.category)) continue;
      const entry = byMerchant.get(r.merchant) ?? { rows: [], months: new Set<string>() };
      entry.rows.push(r);
      entry.months.add(months[i]);
      byMerchant.set(r.merchant, entry);
    }
  });

  const out: RecurringMerchant[] = [];

  for (const [merchant, { rows, months: seen }] of byMerchant) {
    if (seen.size < minMonths) continue;

    // Require recent activity — a subscription cancelled six months ago is not
    // an upcoming bill.
    const sorted = [...rows].sort((a, b) => b.date.getTime() - a.date.getTime());
    const lastSeen = sorted[0].date;
    const monthsSinceLast =
      (new Date().getFullYear() - lastSeen.getFullYear()) * 12 +
      (new Date().getMonth() - lastSeen.getMonth());
    if (monthsSinceLast > 1) continue;

    const amounts = rows.map((r) => r.amount).sort((a, b) => a - b);
    const typicalAmount = amounts[Math.floor(amounts.length / 2)];

    // Coefficient of variation: standard deviation over the mean, so it is
    // comparable across a ₹119 subscription and a ₹22,000 rent payment.
    const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const variance =
      amounts.reduce((sum, a) => sum + (a - mean) ** 2, 0) / amounts.length;
    const amountVariation = mean > 0 ? Math.sqrt(variance) / mean : 0;

    // One charge per month on a steady amount is what makes a due date
    // predictable. 0.15 keeps rent, EMIs and subscriptions in; it excludes
    // food delivery, which recurs monthly but at a different amount each time.
    const chargesPerMonth = rows.length / seen.size;
    const isBill = amountVariation < 0.15 && chargesPerMonth < 1.6;

    out.push({
      merchant,
      category: sorted[0].category,
      icon: sorted[0].icon,
      months: [...seen].sort(),
      typicalAmount: Math.round(typicalAmount),
      dayOfMonth: lastSeen.getDate(),
      lastSeen,
      amountVariation,
      isBill,
    });
  }

  return out.sort((a, b) => b.typicalAmount - a.typicalAmount);
}

/**
 * A spending baseline derived from the user's own trailing months, replacing a
 * hardcoded ₹60,000 that was duplicated across two pages with no budget model
 * behind it and a dead "Add budget" button beside it.
 *
 * Median rather than mean, so one heavy month (a festival, an annual premium)
 * doesn't inflate the line the user is measured against. The current month is
 * excluded because it is only partially elapsed.
 */
export async function getSpendingBaseline(months = 3): Promise<{
  amount: number;
  monthsUsed: number;
}> {
  const keys: string[] = [];
  let m = prevMonth(currentMonth());
  for (let i = 0; i < months; i++) {
    keys.unshift(m);
    m = prevMonth(m);
  }

  const summaries = await Promise.all(keys.map((k) => getTransactionSummary("", k)));
  const totals = summaries
    .map((s) => s.totalExpenses)
    .filter((t) => t > 0)
    .sort((a, b) => a - b);

  if (totals.length === 0) return { amount: 0, monthsUsed: 0 };

  const median = totals[Math.floor(totals.length / 2)];
  // Round to the nearest ₹500 so the figure reads as a budget, not a datum.
  return { amount: Math.round(median / 500) * 500, monthsUsed: totals.length };
}

export interface CreditUtilisation {
  used: number;
  limit: number;
  /** 0-100. Under 30% is the conventional healthy threshold. */
  pct: number;
  cardName: string;
  maskedNumber: string;
}

/**
 * Credit-card utilisation, from the reported balance and sanctioned limit.
 *
 * This replaces a fabricated bureau score (a fixed 765, "+12 this month") that
 * no integration produced. Bureau access in India needs a commercial agreement,
 * so a real score is not available — utilisation is the strongest signal the
 * account feed can actually support, and it is the largest single input to a
 * score anyway.
 */
export async function getCreditUtilisation(): Promise<CreditUtilisation | null> {
  const accounts = await loadAccounts();
  const card = accounts.find((a) => a.fiType === "CREDIT_CARD" && a.creditLimit);
  if (!card?.creditLimit) return null;

  const used = Math.abs(card.balance ?? 0);
  return {
    used,
    limit: card.creditLimit,
    pct: Math.min(100, (used / card.creditLimit) * 100),
    cardName: card.bankName ?? "Credit card",
    maskedNumber: card.maskedAccountNumber,
  };
}

export async function getSpendingCalendarData(month: string): Promise<Record<number, number>> {
  const rows = await monthRows(month);
  const map: Record<number, number> = {};

  for (const r of rows) {
    if (r.type === "expense" && r.category !== "Investments") {
      const day = r.date.getDate();
      map[day] = (map[day] ?? 0) + r.amount;
    }
  }

  return map;
}

export interface EpfContribution {
  month: string; // "YYYY-MM"
  date: Date;
  /** Combined EMP+EMPLOYER credit as reported by EPFO. */
  total: number;
  /** Employee's half — the 80C-eligible portion (assumes equal split). */
  employeeShare: number;
}

/**
 * EPF contributions across ALL linked accounts for the given months.
 * EPF lives in an investment-side account (excluded from spending analysis
 * by TRANSACTIONAL_FI_TYPES), so tax tools must read it through this path.
 */
export async function getEpfContributions(months: string[]): Promise<EpfContribution[]> {
  const accounts = await loadAccounts();
  const wanted = new Set(months);
  const now = new Date();
  const out: EpfContribution[] = [];

  for (const acc of accounts) {
    for (const raw of acc.transactions) {
      if (raw.type !== "CREDIT") continue;
      if (!raw.narration.toUpperCase().startsWith("EPF CONTRIBUTION")) continue;
      const d = new Date(raw.date);
      if (d > now) continue; // never count future-dated rows
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!wanted.has(key)) continue;
      const total = Math.abs(raw.amount);
      out.push({ month: key, date: d, total, employeeShare: Math.round(total / 2) });
    }
  }

  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

export interface InvestmentTransaction {
  account: string;
  date: Date;
  narration: string;
  type: "CREDIT" | "DEBIT";
  amount: number;
}

/**
 * Transactions from investment-side accounts (demat/MF/EPF/FD) — the ones
 * TRANSACTIONAL_FI_TYPES deliberately excludes from spending analysis.
 * Needed to answer "when did I buy X / what did I invest": capital-gains
 * holding periods, ELSS lock-in checks, contribution history.
 */
export async function getInvestmentTransactions(opts?: {
  search?: string;
}): Promise<InvestmentTransaction[]> {
  const accounts = await loadAccounts();
  const now = new Date();
  const q = opts?.search?.toLowerCase();
  const out: InvestmentTransaction[] = [];

  for (const acc of accounts) {
    if (TRANSACTIONAL_FI_TYPES.has(acc.fiType)) continue; // spending accounts live in getTransactions
    for (const raw of acc.transactions) {
      const d = new Date(raw.date);
      if (d > now) continue;
      if (q && !raw.narration.toLowerCase().includes(q)) continue;
      out.push({
        account: acc.bankName ?? acc.accountId,
        date: d,
        narration: raw.narration,
        type: raw.type === "CREDIT" ? "CREDIT" : "DEBIT",
        amount: Math.abs(raw.amount),
      });
    }
  }

  return out.sort((a, b) => b.date.getTime() - a.date.getTime());
}

// ─── Date helpers (re-exported from transactions.ts) ──────────────────────────

export interface MerchantHistory {
  merchant: string;
  months: { month: string; label: string; total: number; count: number }[];
  avgSpent: number;
  thisMonthCount: number;
  thisMonthTotal: number;
  curYear: number;
  prevYear: number;
  curYearTotal: number;
  prevYearTotal: number;
}

// Per-merchant spend, bucketed into the last `windowMonths` months, plus
// year-to-date totals — powers the merchant detail sheet.
export async function getMerchantHistory(
  _userId: string,
  merchant: string,
  windowMonths = 12,
): Promise<MerchantHistory> {
  const accounts = await loadAccounts();
  // A merchant is normally all-income (e.g. payroll) or all-expense, so we
  // aggregate every matching row regardless of type.
  const rows: TransactionRow[] = [];
  for (const acc of accounts) {
    for (const raw of acc.transactions) {
      const row = toRow(raw, acc);
      if (row && row.merchant === merchant) rows.push(row);
    }
  }

  const cur = currentMonth();
  const [cy, cm] = cur.split("-").map(Number);
  const months: MerchantHistory["months"] = [];
  for (let i = windowMonths - 1; i >= 0; i--) {
    let y = cy;
    let m = cm - i;
    while (m <= 0) { m += 12; y--; }
    months.push({
      month: `${y}-${String(m).padStart(2, "0")}`,
      label: new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short" }),
      total: 0,
      count: 0,
    });
  }
  const byMonth = new Map(months.map((b) => [b.month, b]));

  const curYear = cy;
  const prevYear = cy - 1;
  let curYearTotal = 0;
  let prevYearTotal = 0;

  for (const r of rows) {
    const d = new Date(r.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = byMonth.get(key);
    if (bucket) {
      bucket.total += r.amount;
      bucket.count += 1;
    }
    if (d.getFullYear() === curYear) curYearTotal += r.amount;
    else if (d.getFullYear() === prevYear) prevYearTotal += r.amount;
  }

  const withSpend = months.filter((m) => m.total > 0);
  const avgSpent = withSpend.length
    ? withSpend.reduce((s, m) => s + m.total, 0) / withSpend.length
    : 0;
  const thisMonth = byMonth.get(cur);

  return {
    merchant,
    months,
    avgSpent,
    thisMonthCount: thisMonth?.count ?? 0,
    thisMonthTotal: thisMonth?.total ?? 0,
    curYear,
    prevYear,
    curYearTotal,
    prevYearTotal,
  };
}

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function prevMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  const d = new Date(year, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function nextMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  const d = new Date(year, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}
