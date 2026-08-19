/**
 * Portfolio derivation — the investment side of the AA feed.
 *
 * Every figure here is computed from real transactions or AA-reported
 * balances. Nothing is estimated. The one thing the feed cannot give us is a
 * live price, so per-holding market value and per-holding P&L do not exist in
 * this module and must not be invented downstream: `marketSleeve` is the only
 * place a return is quoted, and only because that account's entire cost basis
 * falls inside the AA window. EPF and the FD carry opening balances that
 * predate the window, so their returns are deliberately absent.
 */

import { getAccountSummaries, getInvestmentTransactions } from "./financial-data";
import { lockInFor } from "./ai/lockin";

// ─── Types ────────────────────────────────────────────────────────────────────

export type SleeveKey = "market" | "retirement" | "fixed";

export interface PortfolioAccount {
  id: string;
  name: string;
  sleeve: SleeveKey;
  /** What this account is, in the user's language. */
  kind: string;
  balance: number;
  maskedNumber: string;
  /** Share of total portfolio value, 0–100. */
  weight: number;
  /** Most recent transaction the feed reports for this account. */
  lastActivity: Date | null;
  /**
   * Return vs cost basis, only where the account's whole history is inside the
   * AA window. null means "not derivable" — never render a 0 in its place.
   */
  gain: number | null;
  gainPct: number | null;
  /** Cumulative invested in this account, month by month. */
  series: InvestedPoint[];
}

export interface Sparkline {
  points: number[];
  /**
   * The most recent contribution into this holding. Deliberately NOT a growth
   * percentage: cumulative-invested growth reads as "+1200%" for a young SIP,
   * which in a movement slot looks like a return it is not.
   */
  lastAdded: number;
}

export interface PortfolioHolding {
  key: string;
  symbol: string | null;
  name: string;
  kind: "Equity" | "Mutual fund";
  /** Account this position is held in. */
  account: string;
  /** null for funds — the feed reports rupees, not units. */
  units: number | null;
  avgPrice: number | null;
  invested: number;
  firstBought: Date;
  lastBought: Date;
  lots: { date: Date; amount: number; units: number | null; price: number | null }[];
  /** Monthly SIP instalment, when this holding is funded by one. */
  sipAmount: number | null;
  lockedUntil: Date | null;
  lockLabel: string | null;
  /** Share of invested capital in the market sleeve, 0–100. */
  weight: number;
  /** Cumulative contributions into this holding — real, and not a price line. */
  spark: Sparkline;
  /** The same history at full resolution, for the detail panel's chart. */
  series: InvestedPoint[];
}

export interface AllocationSlice {
  key: string;
  label: string;
  value: number;
  pct: number;
  color: string;
}

export interface ActivityItem {
  id: string;
  date: Date;
  label: string;
  sublabel: string;
  amount: number;
  direction: "in" | "out";
}

export interface InvestedPoint {
  month: string;
  label: string;
  value: number;
}

export interface Portfolio {
  /**
   * When this snapshot was derived. Callers use it for relative labels so a
   * server render and its hydration agree on the day.
   */
  asOf: number;
  /** AA-reported value across every investment account. */
  totalValue: number;
  accounts: PortfolioAccount[];
  allocation: AllocationSlice[];
  /**
   * The only sleeve with a complete cost basis in the AA window, so the only
   * one that can honestly quote a return.
   */
  marketSleeve: {
    value: number;
    invested: number;
    gain: number;
    gainPct: number;
  };
  holdings: PortfolioHolding[];
  holdingMix: AllocationSlice[];
  monthlySip: number;
  sipCount: number;
  nextSipDate: Date;
  dividendsReceived: number;
  epfMonthly: number;
  activity: ActivityItem[];
  investedSeries: InvestedPoint[];
  /**
   * Dated cash flows into the market sleeve — the input a benchmark needs to
   * replay the same schedule into an index.
   */
  marketContributions: { date: Date; amount: number }[];
}

// ─── Narration parsing ────────────────────────────────────────────────────────

const EQUITY_NAMES: Record<string, string> = {
  TCS: "Tata Consultancy Services",
  HDFCBANK: "HDFC Bank",
  INFY: "Infosys",
  RELIANCE: "Reliance Industries",
};

const FUND_NAMES: Record<string, string> = {
  "NIPPON INDIA NIFTY 50 INDEX FUND": "Nippon India Nifty 50 Index Fund",
  "MIRAE ASSET LARGE & MIDCAP FUND": "Mirae Asset Large & Midcap Fund",
  "ELSS TAX SAVER FUND": "Axis ELSS Tax Saver Fund",
};

/** `BUY/TCS/10 SHARES @ ₹4,120.00/NSE` */
const EQUITY_BUY = /^BUY\/([A-Z]+)\/(\d+)\s+SHARES\s+@\s+₹([\d,.]+)/;
/** `BUY/AXISMF/ELSS TAX SAVER FUND DIRECT-G LUMPSUM` */
const FUND_BUY = /^BUY\/[A-Z]+\/(.+?)\s+DIRECT-G(?:\s+LUMPSUM)?$/;
/** `SIP/NIPPON INDIA NIFTY 50 INDEX FUND DIRECT-G` */
const SIP_BUY = /^SIP\/(.+?)\s+DIRECT-G$/;
/** `DIVIDEND/TCS/INTERIM DIV ₹85/SHARE/10 SHARES` */
const DIVIDEND = /^DIVIDEND\/([A-Z]+)\//;
const EPF_CONTRIB = /^EPF CONTRIBUTION/;

function fundLabel(raw: string): string {
  return FUND_NAMES[raw] ?? raw.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase());
}

function money(raw: string): number {
  return Number(raw.replace(/,/g, ""));
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Running total of contributions, one point per month that had any. */
function cumulativeSeries(entries: { date: Date; amount: number }[]): InvestedPoint[] {
  const byMonth = new Map<string, number>();
  for (const e of entries) {
    const k = monthKey(e.date);
    byMonth.set(k, (byMonth.get(k) ?? 0) + e.amount);
  }

  let running = 0;
  return [...byMonth.keys()].sort().map((k) => {
    running += byMonth.get(k) ?? 0;
    const [y, m] = k.split("-").map(Number);
    return {
      month: k,
      label: new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
        month: "short",
        year: "2-digit",
      }),
      value: Math.round(running),
    };
  });
}

/** A contribution row is money going in — a buy, an instalment, an EPF credit. */
function isContribution(tx: { type: "CREDIT" | "DEBIT"; narration: string }): boolean {
  if (DIVIDEND.test(tx.narration)) return false;
  return tx.type === "DEBIT" || EPF_CONTRIB.test(tx.narration);
}

// ─── Sleeves ──────────────────────────────────────────────────────────────────

const SLEEVES: Record<string, { sleeve: SleeveKey; kind: string }> = {
  EQUITIES: { sleeve: "market", kind: "Stocks & mutual funds" },
  NPS: { sleeve: "retirement", kind: "Provident fund" },
  TERM_DEPOSIT: { sleeve: "fixed", kind: "Fixed deposit" },
};

// Chart tokens already defined in globals.css, in the order they read best
// against the orange primary.
const SLEEVE_COLORS: Record<SleeveKey, string> = {
  market: "#FE4800",
  retirement: "#FFAA85",
  fixed: "#2F2A26",
};

const SLEEVE_LABELS: Record<SleeveKey, string> = {
  market: "Stocks & funds",
  retirement: "Provident fund",
  fixed: "Fixed deposit",
};

const MIX_COLORS = ["#FE4800", "#FF7A47", "#FFAA85", "#FFC9B3", "#2F2A26"];

// ─── Derivation ───────────────────────────────────────────────────────────────

export async function getPortfolio(): Promise<Portfolio> {
  const [summaries, txs] = await Promise.all([
    getAccountSummaries(),
    getInvestmentTransactions(),
  ]);

  const now = new Date();

  // ── Accounts and sleeves ──
  const investmentAccounts = summaries.filter((a) => a.fiType in SLEEVES);
  const totalValue = investmentAccounts.reduce((s, a) => s + a.balance, 0);

  const accounts: PortfolioAccount[] = investmentAccounts.map((a) => {
    const sleeve = SLEEVES[a.fiType].sleeve;
    const mine = txs.filter((t) => t.account === a.name);
    const contributions = mine.filter(isContribution);
    const contributed = contributions.reduce((s, t) => s + t.amount, 0);

    // Only the market sleeve has its whole cost basis inside the AA window;
    // EPF and the FD opened earlier, so their return is not ours to state.
    const derivable = sleeve === "market" && contributed > 0;
    const gain = derivable ? a.balance - contributed : null;

    return {
      id: a.id,
      name: a.name,
      sleeve,
      kind: SLEEVES[a.fiType].kind,
      balance: a.balance,
      maskedNumber: a.maskedNumber,
      weight: totalValue > 0 ? (a.balance / totalValue) * 100 : 0,
      lastActivity: mine[0]?.date ?? null,
      gain,
      gainPct: gain !== null ? (gain / contributed) * 100 : null,
      series: cumulativeSeries(contributions),
    };
  });

  const allocation: AllocationSlice[] = (["market", "retirement", "fixed"] as SleeveKey[])
    .map((sleeve) => {
      const value = accounts
        .filter((a) => a.sleeve === sleeve)
        .reduce((s, a) => s + a.balance, 0);
      return {
        key: sleeve,
        label: SLEEVE_LABELS[sleeve],
        value,
        pct: totalValue > 0 ? (value / totalValue) * 100 : 0,
        color: SLEEVE_COLORS[sleeve],
      };
    })
    .filter((s) => s.value > 0);

  // ── Holdings, built from the market sleeve's purchase history ──
  const marketAccountNames = new Set(
    accounts.filter((a) => a.sleeve === "market").map((a) => a.name),
  );

  const byKey = new Map<string, PortfolioHolding>();
  let dividendsReceived = 0;
  let epfMonthly = 0;

  for (const tx of txs) {
    if (EPF_CONTRIB.test(tx.narration)) {
      epfMonthly = tx.amount; // every contribution row carries the same figure
      continue;
    }

    const div = tx.narration.match(DIVIDEND);
    if (div) {
      dividendsReceived += tx.amount;
      continue;
    }

    if (tx.type !== "DEBIT") continue;
    if (!marketAccountNames.has(tx.account)) continue;

    let key: string;
    let holding: Omit<
      PortfolioHolding,
      | "lots"
      | "invested"
      | "firstBought"
      | "lastBought"
      | "weight"
      | "units"
      | "avgPrice"
      | "spark"
      | "series"
    >;
    let units: number | null = null;
    let price: number | null = null;

    const eq = tx.narration.match(EQUITY_BUY);
    const fund = tx.narration.match(FUND_BUY);
    const sip = tx.narration.match(SIP_BUY);

    if (eq) {
      const [, symbol, qty, rate] = eq;
      key = symbol;
      units = Number(qty);
      price = money(rate);
      holding = {
        key,
        symbol,
        account: tx.account,
        name: EQUITY_NAMES[symbol] ?? symbol,
        kind: "Equity",
        sipAmount: null,
        lockedUntil: null,
        lockLabel: null,
      };
    } else if (fund || sip) {
      const raw = (fund?.[1] ?? sip?.[1]) as string;
      key = raw;
      const lock = lockInFor(tx.narration, tx.date, now);
      holding = {
        key,
        symbol: null,
        account: tx.account,
        name: fundLabel(raw),
        kind: "Mutual fund",
        sipAmount: sip ? tx.amount : null,
        lockedUntil: lock?.locked ? lock.unlockDate : null,
        lockLabel: lock?.locked ? lock.section : null,
      };
    } else {
      continue;
    }

    const existing = byKey.get(key);
    if (existing) {
      existing.invested += tx.amount;
      existing.lots.push({ date: tx.date, amount: tx.amount, units, price });
      if (tx.date < existing.firstBought) existing.firstBought = tx.date;
      if (tx.date > existing.lastBought) existing.lastBought = tx.date;
      if (units !== null) existing.units = (existing.units ?? 0) + units;
    } else {
      byKey.set(key, {
        ...holding,
        units,
        avgPrice: null,
        invested: tx.amount,
        firstBought: tx.date,
        lastBought: tx.date,
        lots: [{ date: tx.date, amount: tx.amount, units, price }],
        weight: 0,
        spark: { points: [], lastAdded: 0 },
        series: [],
      });
    }
  }

  const holdings = [...byKey.values()]
    .map((h) => {
      const series = cumulativeSeries(
        h.lots.map((l) => ({ date: l.date, amount: l.amount })),
      );
      const points = series.map((pt) => pt.value);
      const lots = h.lots.sort((a, b) => b.date.getTime() - a.date.getTime());

      return {
        ...h,
        avgPrice: h.units && h.units > 0 ? h.invested / h.units : null,
        lots,
        spark: { points, lastAdded: lots[0]?.amount ?? 0 },
        series,
      };
    })
    .sort((a, b) => b.invested - a.invested);

  const investedMarket = holdings.reduce((s, h) => s + h.invested, 0);
  for (const h of holdings) {
    h.weight = investedMarket > 0 ? (h.invested / investedMarket) * 100 : 0;
  }

  const marketValue = accounts
    .filter((a) => a.sleeve === "market")
    .reduce((s, a) => s + a.balance, 0);
  const gain = marketValue - investedMarket;

  const holdingMix: AllocationSlice[] = holdings.map((h, i) => ({
    key: h.key,
    label: h.symbol ?? h.name,
    value: h.invested,
    pct: h.weight,
    color: MIX_COLORS[i % MIX_COLORS.length],
  }));

  // ── SIPs ──
  const sipHoldings = holdings.filter((h) => h.sipAmount !== null);
  const monthlySip = sipHoldings.reduce((s, h) => s + (h.sipAmount ?? 0), 0);
  const sipDay = sipHoldings[0]?.lastBought.getDate() ?? 7;
  const nextSipDate =
    now.getDate() < sipDay
      ? new Date(now.getFullYear(), now.getMonth(), sipDay)
      : new Date(now.getFullYear(), now.getMonth() + 1, sipDay);

  // ── Activity ──
  const activity: ActivityItem[] = txs.slice(0, 8).map((tx, i) => {
    const eq = tx.narration.match(EQUITY_BUY);
    const fund = tx.narration.match(FUND_BUY);
    const sip = tx.narration.match(SIP_BUY);
    const div = tx.narration.match(DIVIDEND);

    let label = tx.narration.split("/")[0];
    let sublabel = tx.account;

    if (eq) {
      label = `Bought ${EQUITY_NAMES[eq[1]] ?? eq[1]}`;
      sublabel = `${eq[2]} shares @ ₹${eq[3]}`;
    } else if (sip) {
      label = `SIP · ${fundLabel(sip[1])}`;
      sublabel = "Monthly instalment";
    } else if (fund) {
      label = `Bought ${fundLabel(fund[1])}`;
      sublabel = "Lumpsum";
    } else if (div) {
      label = `Dividend · ${EQUITY_NAMES[div[1]] ?? div[1]}`;
      sublabel = tx.narration.split("/")[2] ?? "";
    } else if (EPF_CONTRIB.test(tx.narration)) {
      label = "EPF contribution";
      sublabel = "Employee + employer";
    }

    return {
      id: `${tx.date.toISOString()}-${i}`,
      date: tx.date,
      label,
      sublabel,
      amount: tx.amount,
      direction: tx.type === "CREDIT" ? "in" : "out",
    };
  });

  // ── Cumulative invested, month by month ──
  const investedSeries = cumulativeSeries(txs.filter(isContribution));

  const marketContributions = txs
    .filter((t) => marketAccountNames.has(t.account) && isContribution(t))
    .map((t) => ({ date: t.date, amount: t.amount }))
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  return {
    asOf: now.getTime(),
    totalValue,
    accounts,
    allocation,
    marketSleeve: {
      value: marketValue,
      invested: investedMarket,
      gain,
      gainPct: investedMarket > 0 ? (gain / investedMarket) * 100 : 0,
    },
    holdings,
    holdingMix,
    monthlySip,
    sipCount: sipHoldings.length,
    nextSipDate,
    dividendsReceived,
    epfMonthly,
    activity,
    investedSeries,
    marketContributions,
  };
}
