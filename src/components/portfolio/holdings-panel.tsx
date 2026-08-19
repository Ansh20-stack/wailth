"use client";

import { useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import {
  HoldingDetailSheet,
  LockChip,
  Monogram,
  fmt,
  fmtDate,
} from "./holding-detail-sheet";
import type { PortfolioHolding } from "@/lib/portfolio";
import type { Quote } from "@/lib/quotes";

export function HoldingsPanel({
  holdings,
  quotes,
}: {
  holdings: PortfolioHolding[];
  quotes?: Record<string, Quote | null>;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const active = holdings.find((h) => h.key === openKey) ?? null;

  function open(key: string, el: HTMLElement) {
    returnFocusRef.current = el;
    setOpenKey(key);
  }

  function close() {
    setOpenKey(null);
    returnFocusRef.current?.focus();
  }

  if (holdings.length === 0) {
    return (
      <div className="px-5 py-10 text-center">
        <p className="text-[13px] font-medium text-foreground">No holdings yet</p>
        <p className="mx-auto mt-1 max-w-[38ch] text-[12px] leading-relaxed text-muted-foreground">
          Once a linked demat or mutual-fund account reports a purchase, it shows up here
          with its cost basis and lock-in status.
        </p>
      </div>
    );
  }

  return (
    <>
      <ul className="divide-y divide-border">
        {holdings.map((h) => (
          <li key={h.key}>
            <button
              onClick={(e) => open(h.key, e.currentTarget)}
              className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              <Monogram holding={h} />

              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[13px] font-medium leading-tight text-foreground">
                    {h.name}
                  </span>
                  {h.lockedUntil && <LockChip until={h.lockedUntil} />}
                </span>
                <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
                  {h.units !== null
                    ? `${fmt(h.units)} shares · avg ₹${fmt(h.avgPrice ?? 0)}`
                    : h.sipAmount !== null
                      ? `SIP ₹${fmt(h.sipAmount)}/mo · ${h.lots.length} instalments`
                      : `Lumpsum · ${fmtDate(h.firstBought)}`}
                </span>
              </span>

              <span className="shrink-0 text-right">
                <span className="block font-jakarta text-[14px] font-semibold tabular-nums text-foreground">
                  <span className="font-sans">₹</span>
                  {fmt(h.invested)}
                </span>
                <span className="mt-0.5 block text-[12px] tabular-nums text-muted-foreground">
                  {h.weight.toFixed(1)}%
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <HoldingDetailSheet
        holding={active}
        quote={active ? quotes?.[active.key] : null}
        onClose={close}
      />
    </>
  );
}

/** Small +/- figure that never relies on color alone. */
export function ChangeFigure({ amount, pct }: { amount: number; pct: number }) {
  const up = amount >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <p
      className={`flex items-center gap-1 text-[13px] font-medium ${up ? "text-emerald-700" : "text-rose-600"}`}
    >
      <Icon className="size-3.5" aria-hidden />
      {up ? "+" : "−"}₹{fmt(Math.abs(amount))}
      <span className="font-normal text-muted-foreground">
        ({up ? "+" : "−"}
        {Math.abs(pct).toFixed(1)}% vs invested)
      </span>
    </p>
  );
}
