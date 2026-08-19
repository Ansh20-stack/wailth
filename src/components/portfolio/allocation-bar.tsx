import type { AllocationSlice } from "@/lib/portfolio";

function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

/**
 * Stacked share-of-total bar with a legend beneath. Server-rendered — the bar
 * carries no interaction, so the numbers sit in the legend rather than hiding
 * inside a tooltip.
 */
export function AllocationBar({
  slices,
  caption,
}: {
  slices: AllocationSlice[];
  caption?: string;
}) {
  return (
    <div>
      <div
        className="flex h-2.5 w-full gap-1 overflow-hidden rounded-full"
        role="img"
        aria-label={slices
          .map((s) => `${s.label}: ₹${fmt(s.value)}, ${s.pct.toFixed(1)} percent`)
          .join(". ")}
      >
        {slices.map((s) => (
          <div
            key={s.key}
            className="h-full rounded-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${Math.max(s.pct, 1.5)}%`, backgroundColor: s.color }}
          />
        ))}
      </div>

      <dl className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-x-6 gap-y-4">
        {slices.map((s) => (
          <div key={s.key}>
            <dt className="flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span className="truncate">{s.label}</span>
            </dt>
            <dd className="mt-1 pl-[14px]">
              <span className="font-jakarta text-[15px] font-semibold tabular-nums text-foreground">
                <span className="font-sans">₹</span>
                {fmt(s.value)}
              </span>
              <span className="ml-1.5 text-[12px] tabular-nums text-muted-foreground">
                {s.pct.toFixed(1)}%
              </span>
            </dd>
          </div>
        ))}
      </dl>

      {caption && (
        <p className="mt-4 max-w-[68ch] text-[12px] leading-relaxed text-muted-foreground">{caption}</p>
      )}
    </div>
  );
}
