/**
 * Benchmark comparison — the user's portfolio against an index, on matched
 * cash flows.
 *
 * The naive comparison ("Nifty is up 8% this year, you're up 19%") is wrong for
 * anyone running a SIP: their money went in a bit at a time, so it was never
 * exposed to the index's full-year move. This module instead replays the user's
 * ACTUAL contribution schedule into the index — each rupee buys index units at
 * that month's close — and values the result today. Same money, same dates, one
 * difference: where it went.
 *
 * Index history comes from the Yahoo endpoint `market.ts` already uses. When it
 * is unreachable the comparison returns null and the UI hides the section; it
 * never falls back to invented levels.
 */

export interface BenchmarkPoint {
  month: string;
  label: string;
  /** Cumulative capital contributed by this month. */
  invested: number;
  /** What that same schedule would be worth in the index by this month. */
  benchmark: number;
}

export interface BenchmarkComparison {
  indexKey: BenchmarkKey;
  indexName: string;
  /** Latest index close used for valuation. */
  asOfLabel: string;
  invested: number;
  actualValue: number;
  actualPct: number;
  benchmarkValue: number;
  benchmarkPct: number;
  /** actualPct − benchmarkPct, in percentage points. */
  spreadPct: number;
  series: BenchmarkPoint[];
}

export type BenchmarkKey = "nifty" | "sensex";

export const BENCHMARKS: Record<BenchmarkKey, { symbol: string; name: string }> = {
  nifty: { symbol: "^NSEI", name: "Nifty 50" },
  sensex: { symbol: "^BSESN", name: "Sensex" },
};

export interface Contribution {
  date: Date;
  amount: number;
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
    month: "short",
    year: "2-digit",
  });
}

/** Monthly closes keyed `YYYY-MM`, oldest first. Empty when the feed is down. */
export async function fetchMonthlyCloses(
  symbol: string,
): Promise<Map<string, number>> {
  const out = new Map<string, number>();

  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1mo&range=3y`,
      {
        headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
        next: { revalidate: 21_600 }, // 6h — monthly closes barely move
      },
    );
    if (!res.ok) return out;

    const data = await res.json();
    const result = data?.chart?.result?.[0];
    const stamps: number[] | undefined = result?.timestamp;
    const closes: (number | null)[] | undefined =
      result?.indicators?.quote?.[0]?.close;
    if (!stamps || !closes) return out;

    for (let i = 0; i < stamps.length; i++) {
      const close = closes[i];
      if (close == null) continue;
      out.set(monthKey(new Date(stamps[i] * 1000)), close);
    }
  } catch {
    return out;
  }

  return out;
}

/**
 * Replay `contributions` into the index and compare with `actualValue`.
 * Pure, so the self-check below can drive it without a network call.
 */
export function compareToIndex(
  contributions: Contribution[],
  actualValue: number,
  closes: Map<string, number>,
  meta: { indexKey: BenchmarkKey; indexName: string },
): BenchmarkComparison | null {
  if (contributions.length === 0 || closes.size === 0) return null;

  const byMonth = new Map<string, number>();
  for (const c of contributions) {
    const k = monthKey(c.date);
    byMonth.set(k, (byMonth.get(k) ?? 0) + c.amount);
  }

  const months = [...byMonth.keys()].sort();
  const first = months[0];
  const last = months[months.length - 1];

  // Walk every index month from the first contribution onward, so the line
  // keeps moving in months the user contributed nothing.
  const timeline = [...closes.keys()].sort().filter((m) => m >= first);
  if (timeline.length === 0) return null;

  let units = 0;
  let invested = 0;
  const series: BenchmarkPoint[] = [];

  for (const m of timeline) {
    const close = closes.get(m);
    if (!close) continue;

    const contributed = byMonth.get(m) ?? 0;
    if (contributed > 0) {
      units += contributed / close;
      invested += contributed;
    }

    series.push({
      month: m,
      label: monthLabel(m),
      invested: Math.round(invested),
      benchmark: Math.round(units * close),
    });
  }

  // Every contribution must have found a close, or the comparison is skewed.
  if (Math.round(invested) !== Math.round([...byMonth.values()].reduce((a, b) => a + b, 0))) {
    return null;
  }

  const latestMonth = timeline[timeline.length - 1];
  const latestClose = closes.get(latestMonth);
  if (!latestClose) return null;

  const benchmarkValue = units * latestClose;

  return {
    indexKey: meta.indexKey,
    indexName: meta.indexName,
    asOfLabel: monthLabel(latestMonth > last ? latestMonth : last),
    invested,
    actualValue,
    actualPct: invested > 0 ? ((actualValue - invested) / invested) * 100 : 0,
    benchmarkValue,
    benchmarkPct: invested > 0 ? ((benchmarkValue - invested) / invested) * 100 : 0,
    spreadPct:
      invested > 0
        ? ((actualValue - invested) / invested) * 100 -
          ((benchmarkValue - invested) / invested) * 100
        : 0,
    series,
  };
}

export async function getBenchmark(
  contributions: Contribution[],
  actualValue: number,
  key: BenchmarkKey = "nifty",
): Promise<BenchmarkComparison | null> {
  const { symbol, name } = BENCHMARKS[key];
  const closes = await fetchMonthlyCloses(symbol);
  return compareToIndex(contributions, actualValue, closes, {
    indexKey: key,
    indexName: name,
  });
}
