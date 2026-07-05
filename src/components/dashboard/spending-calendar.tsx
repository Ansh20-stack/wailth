"use client";

const DAY_HEADERS = ["M", "T", "W", "T", "F", "S", "S"];

function formatAmount(n: number) {
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}k`;
  return `₹${n}`;
}

interface SpendingCalendarProps {
  /** day-of-month → total spend (0 or missing = no spend) */
  data: Record<number, number>;
  /** The calendar month as "YYYY-MM" — used to compute grid offset */
  month: string;
  /** Which day is "today" (1-based), or undefined if viewing a past month */
  today?: number;
}

export function SpendingCalendar({ data, month, today }: SpendingCalendarProps) {
  const [year, m] = month.split("-").map(Number);
  const totalDays = new Date(year, m, 0).getDate();

  // Day of week the 1st falls on (0=Mon … 6=Sun in ISO week)
  const rawDow = new Date(year, m - 1, 1).getDay(); // 0=Sun in JS
  const startOffset = rawDow === 0 ? 6 : rawDow - 1; // convert to Mon=0

  const cells: (number | null)[] = [
    ...Array<null>(startOffset).fill(null),
    ...Array.from({ length: totalDays }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="select-none">
      <div className="mb-1 grid grid-cols-7 gap-px">
        {DAY_HEADERS.map((h, i) => (
          <div key={i} className="py-0.5 text-center text-[10px] font-medium text-muted-foreground">
            {h}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-px">
        {cells.map((day, i) => {
          if (!day) return <div key={i} />;
          const amount = data[day] ?? 0;
          const hasSpend = amount > 0;
          const isToday = day === today;

          return (
            <div
              key={i}
              className={`flex flex-col items-center justify-center rounded-md py-1 ${
                hasSpend
                  ? "bg-primary text-white"
                  : isToday
                  ? "bg-muted ring-1 ring-primary/40"
                  : "hover:bg-muted"
              }`}
            >
              <span className={`text-[11px] font-medium leading-none ${hasSpend ? "text-white" : "text-foreground"}`}>
                {day}
              </span>
              {hasSpend && (
                <span className="mt-0.5 text-[9px] leading-none text-white/80">
                  {formatAmount(amount)}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
