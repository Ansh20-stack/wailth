"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useCallback, useRef, useTransition } from "react";
import { Search, X } from "lucide-react";
import { CATEGORIES } from "@/lib/transaction-categories";

interface Props {
  defaultSearch: string;
  defaultCategory: string;
}

export function TransactionFilters({ defaultSearch, defaultCategory }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const push = useCallback(
    (updates: Record<string, string>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(updates)) {
        if (v) params.set(k, v);
        else params.delete(k);
      }
      startTransition(() => {
        router.push(`${pathname}?${params.toString()}`);
      });
    },
    [pathname, router, searchParams]
  );

  const onSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const val = e.target.value;
    debounceRef.current = setTimeout(() => push({ search: val, page: "" }), 300);
  };

  const onCategory = (e: React.ChangeEvent<HTMLSelectElement>) => {
    push({ category: e.target.value, page: "" });
  };

  const hasFilters = !!(defaultSearch || defaultCategory);

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
        <input
          type="search"
          defaultValue={defaultSearch}
          onChange={onSearch}
          placeholder="Search merchants..."
          className="h-9 w-52 rounded-lg border border-border bg-background pl-8 pr-3 text-[13px] placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
        />
      </div>

      {/* Category */}
      <select
        defaultValue={defaultCategory}
        onChange={onCategory}
        className="h-9 rounded-lg border border-border bg-background px-3 pr-8 text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition appearance-none cursor-pointer"
        style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 10px center" }}
      >
        <option value="">All categories</option>
        {CATEGORIES.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>

      {/* Clear */}
      {hasFilters && (
        <button
          onClick={() => push({ search: "", category: "" })}
          className="flex items-center gap-1 h-9 px-3 rounded-lg text-[12px] font-medium text-muted-foreground hover:text-foreground border border-border hover:bg-muted transition"
        >
          <X className="size-3" />
          Clear
        </button>
      )}
    </div>
  );
}
