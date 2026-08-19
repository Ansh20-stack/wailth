"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Repeat, ChevronRight, ChevronDown, Check, Search } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { DONUT_COLORS } from "./category-donut-chart";
import { cn } from "@/lib/utils";
import { CATEGORY_META } from "@/lib/transaction-categories";
import type { TransactionRow } from "@/lib/financial-data";

const CATEGORY_GROUPS: { label: string; key: "expense" | "transfer" | "income" }[] = [
  { label: "Expense", key: "expense" },
  { label: "Transfer", key: "transfer" },
  { label: "Income", key: "income" },
];

function fmt(n: number) {
  return Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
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

function MiniToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors",
        on ? "bg-[#FE4800]" : "bg-muted-foreground/30",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 size-4 rounded-full bg-white shadow transition-all",
          on ? "left-[18px]" : "left-0.5",
        )}
      />
    </button>
  );
}

export function TransactionItem({
  tx,
  subtitle,
  recurring = false,
}: {
  tx: TransactionRow;
  subtitle: string;
  recurring?: boolean;
}) {
  const [hidden, setHidden] = useState(false);
  const [category, setCategory] = useState(tx.category);
  const [catOpen, setCatOpen] = useState(false);
  const [catSearch, setCatSearch] = useState("");
  const catRef = useRef<HTMLDivElement>(null);

  // Close the category picker on outside click.
  useEffect(() => {
    if (!catOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (catRef.current && !catRef.current.contains(e.target as Node)) setCatOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [catOpen]);

  const meta = CATEGORY_META[category] ?? CATEGORY_META.Other;
  const q = catSearch.trim().toLowerCase();
  const matches = Object.entries(CATEGORY_META).filter(([name]) => name.toLowerCase().includes(q));
  const fullDate = new Date(tx.date).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <Sheet>
      <SheetTrigger
        render={
          <button className="flex w-full items-center justify-between border-t border-border/50 px-4 py-2.5 text-left transition-colors hover:bg-muted/30" />
        }
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <MerchantIcon icon={tx.icon} category={tx.category} />
          <span className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-foreground">{tx.merchant}</span>
            <span className="block text-[11px] text-muted-foreground">{subtitle}</span>
          </span>
        </span>
        <span
          className={cn(
            "ml-2 shrink-0 tabular-nums text-[12px] font-medium",
            tx.type === "income" ? "text-emerald-600" : "text-muted-foreground",
          )}
        >
          {tx.type === "income" ? "+" : "−"}₹{fmt(tx.amount)}
        </span>
      </SheetTrigger>

      <SheetContent side="right" className="w-[400px] max-w-full gap-0 overflow-y-auto p-0 sm:max-w-[400px]">
        <SheetHeader className="px-6 pt-5 pb-0">
          <SheetTitle className="text-[13px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            {tx.merchant}
          </SheetTitle>
        </SheetHeader>

        {/* Amount block */}
        <div className="flex flex-col items-center gap-3 px-6 py-6">
          {recurring && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-[12px] font-medium text-foreground">
              <Repeat className="size-3.5" />
              Recurring
            </span>
          )}
          <p className="font-jakarta text-[34px] font-bold leading-none tracking-tight">
            <span className="font-sans">₹</span>
            {fmt(tx.amount)}
          </p>
          <div ref={catRef} className="relative">
            <button
              type="button"
              onClick={() => setCatOpen((o) => !o)}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-[13px] font-medium shadow-sm transition-colors hover:bg-muted/50"
            >
              <span
                className="flex size-5 items-center justify-center rounded-full text-[12px]"
                style={{ background: meta.color + "22" }}
              >
                {meta.icon}
              </span>
              {category}
              <ChevronDown
                className={cn("size-4 text-muted-foreground transition-transform", catOpen && "rotate-180")}
              />
            </button>

            {catOpen && (
              <div className="absolute top-full left-1/2 z-50 mt-2 w-64 -translate-x-1/2 rounded-2xl border border-border bg-popover p-2 text-left shadow-xl">
                <div className="relative mb-1.5">
                  <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    autoFocus
                    value={catSearch}
                    onChange={(e) => setCatSearch(e.target.value)}
                    placeholder="Search"
                    className="w-full rounded-lg border border-border bg-background py-2 pr-3 pl-8 text-[13px] outline-none transition-colors focus:border-primary/50"
                  />
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {CATEGORY_GROUPS.map((group) => {
                    const items = matches.filter(([, m]) => m.group === group.key);
                    if (items.length === 0) return null;
                    return (
                      <div key={group.key}>
                        <p className="px-2 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                          {group.label}
                        </p>
                        {items.map(([name, m]) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() => {
                              setCategory(name);
                              setCatOpen(false);
                              setCatSearch("");
                            }}
                            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-muted"
                          >
                            <span
                              className="flex size-6 items-center justify-center rounded-full text-[13px]"
                              style={{ background: m.color + "22" }}
                            >
                              {m.icon}
                            </span>
                            <span className="flex-1 truncate">{name}</span>
                            {name === category && <Check className="size-4 shrink-0 text-foreground" />}
                          </button>
                        ))}
                      </div>
                    );
                  })}
                  {matches.length === 0 && (
                    <p className="px-2 py-3 text-center text-[12px] text-muted-foreground">No categories</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Details card */}
        <div className="mx-6 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between px-4 py-3.5">
            <span className="text-[11px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">Date</span>
            <span className="text-[13px] font-medium text-foreground">{fullDate}</span>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 px-4 py-3.5">
            <span className="text-[11px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">Merchant</span>
            <span className="flex items-center gap-1 text-[13px] font-medium text-foreground">
              {tx.merchant}
              <ChevronRight className="size-4 text-muted-foreground" />
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 px-4 py-3.5">
            <span className="text-[11px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">Hide transaction</span>
            <MiniToggle on={hidden} onToggle={() => setHidden((h) => !h)} />
          </div>
          <button
            onClick={() => toast("Split transaction — coming soon")}
            className="flex w-full items-center justify-between border-t border-border/60 px-4 py-3.5 text-left transition-colors hover:bg-muted/40"
          >
            <span className="text-[11px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">Split transaction</span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </button>
        </div>

        {/* Edit */}
        <div className="flex justify-center px-6 py-6">
          <button
            onClick={() => toast("Edit transaction — coming soon")}
            className="rounded-full border border-border px-6 py-2.5 text-[12px] font-semibold tracking-[0.06em] text-foreground uppercase transition-colors hover:bg-muted"
          >
            Edit transaction
          </button>
        </div>

        {/* Account footer */}
        {tx.account && (
          <div className="flex flex-col items-center gap-0.5 px-6 pb-8 text-center">
            <span className="text-[12px] text-muted-foreground">{tx.account.name}</span>
            <span className="text-[12px] text-muted-foreground">{tx.merchant}</span>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
