/**
 * Live prices for the user's holdings.
 *
 * Same Yahoo chart endpoint `market.ts` and `benchmark.ts` already use, so no
 * new dependency and no API key. One request per holding returns both the quote
 * and a year of daily closes, and the panel slices that locally for its
 * 1W/1M/3M/6M/YTD/1Y ranges rather than re-fetching per range.
 *
 * What this endpoint does NOT carry: market cap, P/E, revenue growth, company
 * descriptions. Those live behind `quoteSummary`, which now answers 401
 * "Invalid Crumb" without an authenticated session. Nothing here fabricates
 * them — a holding with no resolvable symbol simply returns null and the panel
 * falls back to cost-basis-only.
 */

/** Yahoo symbol per holding key, as produced by portfolio.ts. */
const SYMBOLS: Record<string, string> = {
  // NSE equities
  TCS: "TCS.NS",
  HDFCBANK: "HDFCBANK.NS",
  INFY: "INFY.NS",
  RELIANCE: "RELIANCE.NS",
  // Mutual funds — direct-growth plans, matching what the feed reports
  "NIPPON INDIA NIFTY 50 INDEX FUND": "0P0000XVE4.BO",
  "MIRAE ASSET LARGE & MIDCAP FUND": "0P0000XV9V.BO",
  "ELSS TAX SAVER FUND": "0P0000XVU7.BO",
};

export interface PricePoint {
  /** Epoch ms — the panel formats per range. */
  t: number;
  c: number;
}

export interface Quote {
  symbol: string;
  longName: string | null;
  currency: string;
  price: number;
  /** Previous session's close, for the day move. */
  previousClose: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  volume: number | null;
  isFund: boolean;
  /** Up to one year of daily closes, oldest first. */
  history: PricePoint[];
}

export function symbolFor(holdingKey: string): string | null {
  return SYMBOLS[holdingKey] ?? null;
}

async function fetchQuote(symbol: string): Promise<Quote | null> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1y`,
      {
        headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
        next: { revalidate: 900 }, // 15 min
      },
    );
    if (!res.ok) return null;

    const data = await res.json();
    const result = data?.chart?.result?.[0];
    const meta = result?.meta;
    if (!meta?.regularMarketPrice) return null;

    const stamps: number[] = result.timestamp ?? [];
    const closes: (number | null)[] = result.indicators?.quote?.[0]?.close ?? [];

    const history: PricePoint[] = [];
    for (let i = 0; i < stamps.length; i++) {
      const c = closes[i];
      if (c == null) continue;
      history.push({ t: stamps[i] * 1000, c });
    }

    return {
      symbol,
      longName: meta.longName ?? meta.shortName ?? null,
      currency: meta.currency ?? "INR",
      price: meta.regularMarketPrice,
      // For range=1y this is the close a year ago, so prefer the series' own
      // second-to-last point for a day move.
      previousClose:
        history.length > 1 ? history[history.length - 2].c : (meta.chartPreviousClose ?? null),
      fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh ?? null,
      fiftyTwoWeekLow: meta.fiftyTwoWeekLow ?? null,
      volume: meta.regularMarketVolume ?? null,
      isFund: symbol.startsWith("0P"),
      history,
    };
  } catch {
    return null;
  }
}

/** Quotes for the given holding keys. Missing or failed lookups map to null. */
export async function getQuotes(
  holdingKeys: string[],
): Promise<Record<string, Quote | null>> {
  const wanted = holdingKeys
    .map((key) => ({ key, symbol: symbolFor(key) }))
    .filter((x): x is { key: string; symbol: string } => x.symbol !== null);

  const results = await Promise.all(wanted.map((w) => fetchQuote(w.symbol)));

  const out: Record<string, Quote | null> = {};
  for (const key of holdingKeys) out[key] = null;
  wanted.forEach((w, i) => {
    out[w.key] = results[i];
  });
  return out;
}
