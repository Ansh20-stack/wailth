"use client";

import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";

interface MonthSelectProps {
  current: string;
  months: { value: string; label: string }[];
}

export function MonthSelect({ current, months }: MonthSelectProps) {
  const router = useRouter();

  return (
    <div className="relative">
      <select
        value={current}
        onChange={(e) => router.push(`?compare=${e.target.value}`)}
        className="appearance-none cursor-pointer rounded-full border border-border bg-white py-1.5 pl-3.5 pr-8 text-[13px] font-medium text-foreground shadow-sm transition-colors hover:bg-muted focus:outline-none"
      >
        {months.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}
