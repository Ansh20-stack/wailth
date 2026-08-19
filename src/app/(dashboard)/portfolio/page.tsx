import { Suspense } from "react";

import { PillTabBar } from "@/components/ui/pill-tab-bar";
import { AllocationBar } from "@/components/portfolio/allocation-bar";
import { HoldingsPanel } from "@/components/portfolio/holdings-panel";
import { PortfolioOverview } from "@/components/portfolio/portfolio-overview";
import { getPortfolio } from "@/lib/portfolio";
import { getBenchmark } from "@/lib/benchmark";
import { getQuotes } from "@/lib/quotes";

export const metadata = { title: "Portfolio | WAILTH" };

const PORTFOLIO_TABS = ["Overview", "Holdings"] as const;
type PortfolioTab = (typeof PORTFOLIO_TABS)[number];

interface Props {
  searchParams: Promise<{ tab?: string }>;
}

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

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

export default async function PortfolioPage({ searchParams }: Props) {
  const sp = await searchParams;
  const activeTab: PortfolioTab = sp.tab === "holdings" ? "Holdings" : "Overview";

  const p = await getPortfolio();

  // Both indices up front so the picker switches instantly; each response is
  // cached for 6h and a failure degrades to "index data unavailable".
  const [nifty, sensex, quotes] = await Promise.all([
    getBenchmark(p.marketContributions, p.marketSleeve.value, "nifty"),
    getBenchmark(p.marketContributions, p.marketSleeve.value, "sensex"),
    getQuotes(p.holdings.map((h) => h.key)),
  ]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Header */}
      <header className="shrink-0 bg-white px-4 pt-6 pb-5 sm:px-8">
        <h1 className="font-jakarta text-[28px] font-bold leading-none tracking-tight text-foreground">
          Portfolio
        </h1>
        <div className="mt-4">
          <Suspense fallback={<div className="h-11" />}>
            <PillTabBar tabs={PORTFOLIO_TABS} active={activeTab} />
          </Suspense>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pt-5 pb-8 sm:px-8">
        {activeTab === "Overview" ? (
          <PortfolioOverview
            portfolio={p}
            benchmarks={{ nifty, sensex }}
            quotes={quotes}
            renderedAt={p.asOf}
          />
        ) : (
          <div className="max-w-[900px] space-y-4">
            <Card>
              <div className="flex items-center justify-between px-5 pt-5">
                <CardLabel>All holdings</CardLabel>
                <span className="text-[12px] tabular-nums text-muted-foreground">
                  ₹{fmt(p.marketSleeve.invested)} invested
                </span>
              </div>
              <div className="mt-2">
                <HoldingsPanel holdings={p.holdings} quotes={quotes} />
              </div>
            </Card>

            <Card>
              <div className="px-5 pt-5">
                <CardLabel>Mix by amount invested</CardLabel>
              </div>
              <div className="px-5 pt-4 pb-5">
                <AllocationBar
                  slices={p.holdingMix}
                  caption="Cost basis per holding. Live prices aren't in the account feed, so this is what you put in — not what it's worth today."
                />
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
