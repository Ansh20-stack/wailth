/**
 * Unified financial data service.
 * Powered by whichever BankProvider is active (mock → Finvu → live AA).
 * All UI code imports from here. Switching BANK_PROVIDER never touches the UI.
 */

import { cache } from "react";
import { fetchAccountData } from "./aa/client";
import type { AccountData, AATransaction } from "./aa/types";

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

  // Investments — SIP, equity, ELSS, MF
  if (m === "sip" || n.startsWith("sip/")) return "Investments";
  if (m === "equity" || m === "mf" || n.startsWith("buy/")) return "Investments";
  if (n.includes("axismf") || n.includes("elss") || n.includes("tax saver fund")) return "Investments";
  if (n.includes("nippon") && n.includes("amc")) return "Investments";
  if (n.includes("mirae") && n.includes("amc")) return "Investments";
  if (n.includes(".amc@")) return "Investments";

  // EPF
  if (n.startsWith("epf") || m === "epf") return "Investments";

  // Rent / Housing
  if (n.includes("/rent/") || n.includes("rent")) return "Housing";
  if (n.includes("home loan") || n.includes("housing loan")) return "Housing";

  // EMI (consumer loans)
  if (n.startsWith("emi/") || (n.includes("emi") && n.includes("bajaj"))) return "EMI";

  // Insurance
  if (n.startsWith("nach/lic") || (n.includes("nach") && n.includes("premium"))) return "Insurance";
  if (n.includes("insurance premium") || n.includes("lic policy")) return "Insurance";

  // Subscriptions
  if (n.includes("netflix") || n.includes("spotify") || n.includes("hotstar")) return "Subscriptions";
  if (n.includes("prime video") || n.includes("youtube premium") || n.includes("google one")) return "Subscriptions";
  if (n.includes("subscription") && !n.includes("electricity")) return "Subscriptions";

  // Utilities
  if (n.includes("jioprepaid") || n.includes("airtel prepaid") || n.includes("recharge")) return "Utilities";
  if (n.includes("bescom") || n.includes("electricity")) return "Utilities";
  if (n.includes("bwssb") || n.includes("water bill")) return "Utilities";
  if (n.includes("gas bill") || n.includes("piped gas")) return "Utilities";

  // Transport
  if (n.includes("hpclfuel") || n.includes("/fuel") || n.includes("petrol") || n.includes("iocl@")) return "Transport";
  if (n.includes("ola@") || n.includes("uber@") || n.includes("rapido") || n.includes("ride booking")) return "Transport";
  if (n.includes("metro") || n.includes("irctc") || n.includes("bmtc")) return "Transport";

  // Food & dining
  if (n.includes("swiggy@") || n.includes("zomato@")) return "Food";
  if (n.includes("instamart")) return "Food";
  if (n.includes("starbucks") || n.includes("barbeque nation") || n.includes("social/")) return "Food";
  if (n.includes("dineout") || n.includes("christmas dinner") || n.includes("valentines")) return "Food";
  if (n.includes("hamper")) return "Food";

  // Groceries
  if (n.includes("bigbasket") || n.includes("zepto@") || n.includes("blinkit")) return "Groceries";
  if (n.includes("grocery") || n.includes("supermarket")) return "Groceries";

  // Health
  if (n.includes("apollo") || n.includes("pharmacy") || n.includes("hospital")) return "Health";
  if (n.includes("medplus") || n.includes("netmeds") || n.includes("1mg") || n.includes("clinic")) return "Health";

  // Shopping
  if (n.includes("amazon@") || n.includes("amazon.in")) return "Shopping";
  if (n.includes("flipkart") || n.includes("myntra") || n.includes("nykaa")) return "Shopping";
  if (n.includes("meesho") || n.includes("croma") || n.includes("decathlon")) return "Shopping";
  if (n.includes("zara/") || n.includes("tanishq") || n.includes("samsung authorised")) return "Shopping";
  if (n.includes("diwali") && (n.includes("gift") || n.includes("shopping"))) return "Shopping";

  // Entertainment / Travel
  if (n.includes("makemytrip") || n.includes("goibibo") || n.includes("flight") || n.includes("treebo") || n.includes("oyo")) return "Entertainment";
  if (n.includes("bookmyshow") || n.includes("pvr") || n.includes("inox")) return "Entertainment";

  // Cash
  if (n.includes("atm wdl") || n.includes("atm wd/") || n.startsWith("atm wd")) return "Cash";

  // CC payment — skip as expense
  if (n.includes("payment received") && n.includes("thank you")) return "_skip";

  return "Other";
}

const CATEGORY_ICONS: Record<string, string> = {
  Food: "🍔",
  Groceries: "🛒",
  Housing: "🏠",
  Shopping: "🛍️",
  Transport: "🚗",
  Entertainment: "✈️",
  Subscriptions: "📱",
  Health: "💊",
  Utilities: "⚡",
  Income: "💼",
  Investments: "📈",
  Insurance: "🛡️",
  EMI: "💳",
  Cash: "💵",
  Other: "📦",
};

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
    } else if (r.category !== "Investments") {
      // SIPs etc are expenses from the account, but not "spending"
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
    if (r.type === "expense" && r.category !== "Investments") {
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
    if (r.type === "expense" && r.category !== "Investments") {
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
 * Approximate net worth history over the last 12 months.
 * Derived from current net worth and estimated monthly savings trajectory.
 */
export async function getNetWorthHistory(): Promise<
  { month: string; label: string; value: number }[]
> {
  const currentNW = await getNetWorth();

  // Estimated month-over-month net worth growth (oldest → newest, 12 entries)
  // Based on ~₹33K monthly savings + investment appreciation + bonuses
  const monthlyDeltas = [
    28_500, 31_000, 29_500, 54_000, // Aug–Nov 2025 (Nov: Diwali bonus)
    47_000, 32_000, 83_000, 35_000, // Dec 2025 (YE bonus) – Mar 2026 (ELSS heavy)
    38_500, 52_000, 38_500, 34_000, // Apr–Jul 2026
  ];

  // Walk backwards from the live figure so the series ALWAYS ends at the
  // actual current net worth — a chart showing ₹8.92L next to a table saying
  // ₹9.26L reads as a data bug to the user. (Uses the last 11 deltas as the
  // 11 transitions between 12 points.)
  const now = new Date();
  const values: number[] = new Array(12);
  values[11] = currentNW;
  for (let k = 10; k >= 0; k--) {
    values[k] = values[k + 1] - (monthlyDeltas[k + 1] ?? 0);
  }

  const result: { month: string; label: string; value: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
    result.push({ month: key, label, value: Math.round(values[11 - i]) });
  }

  return result;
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
