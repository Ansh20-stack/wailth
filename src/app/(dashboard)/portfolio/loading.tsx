export default function PortfolioLoading() {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F6F5F3]">
      {/* Header */}
      <header className="shrink-0 bg-white px-8 pt-6 pb-5">
        <div className="h-8 w-36 animate-pulse rounded-lg bg-muted" />
        <div className="mt-4 h-11 w-52 animate-pulse rounded-full bg-muted" />
      </header>

      <div className="flex-1 overflow-y-auto px-8 pt-5 pb-8">
        <div className="grid items-start gap-4 lg:grid-cols-[268px_1fr]">
          {/* Left rail */}
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="px-4 pt-4 pb-3">
                <div className="h-3 w-20 animate-pulse rounded bg-muted" />
                <div className="mt-4 space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-2.5">
                      <div className="size-8 shrink-0 animate-pulse rounded-full bg-muted" />
                      <div className="flex-1">
                        <div className="h-2.5 w-24 animate-pulse rounded bg-muted" />
                        <div className="mt-1.5 h-2.5 w-16 animate-pulse rounded bg-muted" />
                      </div>
                      <div className="h-2.5 w-14 animate-pulse rounded bg-muted" />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
              >
                <div className="px-4 pt-4 pb-4">
                  <div className="h-3 w-28 animate-pulse rounded bg-muted" />
                  <div className="mt-3 h-3.5 w-full animate-pulse rounded bg-muted" />
                  <div className="mt-1.5 h-3.5 w-3/5 animate-pulse rounded bg-muted" />
                  <div className="mt-3 h-10 w-full animate-pulse rounded-xl bg-muted" />
                </div>
              </div>
            ))}
          </div>

          {/* Main column */}
          <div className="space-y-4">
            {/* Portfolio + chart */}
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="flex items-center justify-between px-5 pt-5">
                <div className="h-3 w-20 animate-pulse rounded bg-muted" />
                <div className="h-7 w-16 animate-pulse rounded-full bg-muted" />
              </div>
              <div className="px-5 pt-4">
                <div className="h-2.5 w-20 animate-pulse rounded bg-muted" />
                <div className="mt-2 h-9 w-52 animate-pulse rounded-lg bg-muted" />
                <div className="mt-2.5 h-3 w-44 animate-pulse rounded bg-muted" />
              </div>
              <div className="mt-4 h-48 animate-pulse bg-muted" />
            </div>

            {/* Holdings — two columns */}
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="flex items-center justify-between px-5 pt-5">
                <div className="h-3 w-20 animate-pulse rounded bg-muted" />
                <div className="h-6 w-32 animate-pulse rounded-full bg-muted" />
              </div>
              <div className="grid gap-x-8 gap-y-6 px-5 pt-4 pb-5 md:grid-cols-2">
                {Array.from({ length: 2 }).map((_, col) => (
                  <div key={col}>
                    <div className="h-3.5 w-28 animate-pulse rounded bg-muted" />
                    <div className="mt-4 space-y-3.5">
                      {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="flex items-center gap-2.5">
                          <div className="size-8 shrink-0 animate-pulse rounded-full bg-muted" />
                          <div className="flex-1">
                            <div className="h-2.5 w-16 animate-pulse rounded bg-muted" />
                            <div className="mt-1.5 h-2.5 w-24 animate-pulse rounded bg-muted" />
                          </div>
                          <div className="h-2.5 w-12 animate-pulse rounded bg-muted" />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Allocation */}
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="flex items-center justify-between px-5 pt-5">
                <div className="h-3 w-28 animate-pulse rounded bg-muted" />
                <div className="h-6 w-28 animate-pulse rounded-full bg-muted" />
              </div>
              <div className="px-5 pt-4 pb-5">
                <div className="h-2.5 w-full animate-pulse rounded-full bg-muted" />
                <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-6">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i}>
                      <div className="h-2.5 w-24 animate-pulse rounded bg-muted" />
                      <div className="mt-2 h-4 w-28 animate-pulse rounded bg-muted" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
