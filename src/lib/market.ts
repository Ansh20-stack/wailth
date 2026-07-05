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
      headline: `Nifty 50 flat at ${valueStr} — markets consolidating.`,
      context: "A quiet session. Good day to review your portfolio allocation or set up a new SIP.",
    };
  }

  if (isUp && isBig) {
    return {
      headline: `Nifty 50 up ${pctStr}% to ${valueStr} — broad-based rally.`,
      context: "Strong gains today. Your equity holdings and mutual funds are likely up. No action needed.",
    };
  }

  if (isUp) {
    return {
      headline: `Nifty 50 gains ${pctStr}% to ${valueStr}.`,
      context: "Mild gains. Your equity SIPs continue to compound steadily.",
    };
  }

  if (isBig) {
    return {
      headline: `Nifty 50 down ${pctStr}% to ${valueStr} — markets under pressure.`,
      context: "Stay the course. SIPs buy more units during dips — this works in your favour long-term.",
    };
  }

  return {
    headline: `Nifty 50 slips ${pctStr}% to ${valueStr}.`,
    context: "Minor pullback. Fixed deposits and debt funds are unaffected by today's move.",
  };
}

export async function getMarketBrief(): Promise<MarketBrief> {
  const [nifty, sensex] = await Promise.all([
    fetchIndex("^NSEI", "Nifty 50"),
    fetchIndex("^BSESN", "Sensex"),
  ]);

  const indices = [nifty, sensex].filter((x): x is MarketIndex => x !== null);
  const { headline, context } = buildBrief(indices);

  return { indices, headline, context };
}
