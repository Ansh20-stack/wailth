export interface MarketIndex {
  name: string;
  value: number;
  change: number;
  changePct: number;
}

export interface MarketBrief {
  indices: MarketIndex[];
  headline: string;
  context: string;
  /** Real daily closes for the primary index, oldest first. Empty if the feed is down. */
  history: { day: number; value: number }[];
}

/**
 * Daily closes for the last ~30 sessions. Same endpoint as fetchIndex, one
 * extra call, cached for 15 minutes — the Market Watch sparkline used to be a
 * hardcoded array, which sat directly under the live index tile and disagreed
 * with it on screen.
 */
async function fetchHistory(symbol: string): Promise<{ day: number; value: number }[]> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1mo`,
      {
        headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
        next: { revalidate: 900 },
      },
    );
    if (!res.ok) return [];
    const data = await res.json();
    const closes: (number | null)[] = data?.chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? [];
    return closes
      .filter((c): c is number => c != null)
      .map((value, i) => ({ day: i + 1, value }));
  } catch {
    return [];
  }
}

async function fetchIndex(symbol: string, name: string): Promise<MarketIndex | null> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=2d`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0",
          "Accept": "application/json",
        },
        next: { revalidate: 300 }, // cache 5 minutes
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const meta = data?.chart?.result?.[0]?.meta;
    if (!meta) return null;

    const value = meta.regularMarketPrice ?? 0;
    const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? value;
    const change = value - prevClose;
    const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;

    return { name, value, change, changePct };
  } catch {
    return null;
  }
}

function buildBrief(indices: MarketIndex[]): { headline: string; context: string } {
  const primary = indices[0];
  const name = primary?.name ?? "The market";
  if (!primary) {
    return {
      headline: "Market data unavailable right now.",
      context: "Check back shortly — we're having trouble reaching the feed.",
    };
  }

  const valueStr = primary.value.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  const pctStr = Math.abs(primary.changePct).toFixed(2);
  const isUp = primary.changePct > 0;
  const isFlat = Math.abs(primary.changePct) < 0.25;
  const isBig = Math.abs(primary.changePct) > 1.5;

  if (isFlat) {
    return {
      headline: `${name} flat at ${valueStr} — markets consolidating.`,
      context: "A quiet session — little movement across the index.",
    };
  }

  if (isUp && isBig) {
    return {
      headline: `${name} up ${pctStr}% to ${valueStr} — broad-based rally.`,
      context: "A broad advance across the index today.",
    };
  }

  if (isUp) {
    return {
      headline: `${name} gains ${pctStr}% to ${valueStr}.`,
      context: "Mild gains on the session.",
    };
  }

  if (isBig) {
    return {
      headline: `${name} down ${pctStr}% to ${valueStr} — markets under pressure.`,
      context: "A broad decline across the index today.",
    };
  }

  return {
    headline: `${name} slips ${pctStr}% to ${valueStr}.`,
    context: "A minor pullback on the session.",
  };
}

export async function getMarketBrief(): Promise<MarketBrief> {
  const [nifty, sensex, history] = await Promise.all([
    fetchIndex("^NSEI", "Nifty 50"),
    fetchIndex("^BSESN", "Sensex"),
    fetchHistory("^NSEI"),
  ]);

  const indices = [nifty, sensex].filter((x): x is MarketIndex => x !== null);
  const { headline, context } = buildBrief(indices);

  return { indices, headline, context, history };
}
