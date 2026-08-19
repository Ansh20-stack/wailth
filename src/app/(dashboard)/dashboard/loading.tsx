export default function DashboardLoading() {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <header className="shrink-0 bg-white px-4 pt-6 pb-0 sm:px-8">
        <div className="h-7 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="mt-2 h-3 w-64 animate-pulse rounded bg-muted" />
        <div className="mt-4 h-px bg-border" />
      </header>

      <div className="mt-6 flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <main className="min-w-0 flex-1 lg:overflow-y-auto">
          <div className="mx-auto max-w-[820px] space-y-8 px-4 pb-7 sm:px-8">
            {/* Net worth hero */}
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="px-5 pt-5">
                <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                <div className="mt-3 h-10 w-56 animate-pulse rounded-lg bg-muted" />
                <div className="mt-2 h-3 w-44 animate-pulse rounded bg-muted" />
              </div>
              <div className="mt-4 h-40 animate-pulse bg-muted" />
            </div>

            {/* Spent this month */}
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="px-5 pt-5">
                <div className="h-3 w-32 animate-pulse rounded bg-muted" />
                <div className="mt-3 h-8 w-44 animate-pulse rounded-lg bg-muted" />
                <div className="mt-2 h-3 w-52 animate-pulse rounded bg-muted" />
              </div>
              <div className="grid gap-6 px-5 py-5 md:grid-cols-[1fr_auto] md:gap-8">
                <div className="h-40 animate-pulse rounded-xl bg-muted" />
                <div className="w-full space-y-3 md:w-[220px]">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <div className="size-5 animate-pulse rounded bg-muted" />
                        <div>
                          <div className="h-2.5 w-24 animate-pulse rounded bg-muted" />
                          <div className="mt-1 h-2.5 w-12 animate-pulse rounded bg-muted" />
                        </div>
                      </div>
                      <div className="h-2.5 w-14 animate-pulse rounded bg-muted" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </main>

        <aside className="w-full space-y-4 px-4 pb-5 lg:w-[272px] lg:shrink-0 lg:overflow-y-auto">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
            >
              <div className="px-4 py-4">
                <div className="h-3 w-28 animate-pulse rounded bg-muted" />
                <div className="mt-3 h-7 w-32 animate-pulse rounded-lg bg-muted" />
                <div className="mt-3 h-2 w-full animate-pulse rounded-full bg-muted" />
              </div>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
