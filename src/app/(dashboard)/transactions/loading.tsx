export default function SpendingsLoading() {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F6F5F3]">

      {/* Header */}
      <header className="shrink-0 bg-white px-4 pt-6 pb-0 sm:px-8">
        <div className="h-8 w-36 animate-pulse rounded-lg bg-muted" />
        <div className="mt-4 h-px bg-border" />
      </header>

      <div className="mt-6 flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <main className="min-w-0 flex-1 lg:overflow-y-auto">
          <div className="space-y-8 px-4 pb-7 sm:px-8">

            {/* Hero card */}
            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-5 pt-5">
                {/* Label + MonthSelect */}
                <div className="flex items-center justify-between">
                  <div className="h-3 w-28 animate-pulse rounded bg-muted" />
                  <div className="h-7 w-28 animate-pulse rounded-full bg-muted" />
                </div>
                {/* Amount */}
                <div className="mt-3">
                  <div className="h-3 w-16 animate-pulse rounded bg-muted" />
                  <div className="mt-2 h-10 w-48 animate-pulse rounded-lg bg-muted" />
                  <div className="mt-2 h-3 w-32 animate-pulse rounded bg-muted" />
                  <div className="mt-2 flex gap-4">
                    <div className="h-3 w-14 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-14 animate-pulse rounded bg-muted" />
                  </div>
                </div>
              </div>
              {/* Chart */}
              <div className="mt-3 h-48 animate-pulse bg-muted" />
              {/* Budget bar */}
              <div className="px-5 pt-3 pb-4">
                <div className="flex justify-between mb-1.5">
                  <div className="h-2.5 w-40 animate-pulse rounded bg-muted" />
                  <div className="h-2.5 w-20 animate-pulse rounded bg-muted" />
                </div>
                <div className="h-1.5 w-full animate-pulse rounded-full bg-muted" />
              </div>
            </div>

            {/* Two panels */}
            <div className="grid gap-4 md:grid-cols-2">
              {[0, 1].map((i) => (
                <div key={i} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                  <div className="px-4 pt-4 pb-3">
                    <div className="h-3.5 w-36 animate-pulse rounded bg-muted" />
                  </div>
                  {Array.from({ length: 5 }).map((_, r) => (
                    <div
                      key={r}
                      className="flex items-center justify-between border-t border-border/50 px-4 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 animate-pulse rounded-xl bg-muted shrink-0" />
                        <div>
                          <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                          <div className="mt-1.5 h-2.5 w-14 animate-pulse rounded bg-muted" />
                        </div>
                      </div>
                      <div className="h-3 w-14 animate-pulse rounded bg-muted" />
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {/* For You strip */}
            <div>
              <div className="mb-3">
                <div className="h-4 w-16 animate-pulse rounded bg-muted" />
              </div>
              <div className="flex gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="min-w-[190px] shrink-0 rounded-2xl border border-border bg-card shadow-sm p-4"
                  >
                    <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
                    <div className="mt-3 h-6 w-28 animate-pulse rounded-lg bg-muted" />
                    <div className="mt-2 h-2.5 w-full animate-pulse rounded bg-muted" />
                    <div className="mt-1.5 h-2.5 w-3/4 animate-pulse rounded bg-muted" />
                  </div>
                ))}
              </div>
            </div>

          </div>
        </main>

        {/* Aside */}
        <aside className="w-full space-y-4 bg-[#F6F5F3] px-4 pb-5 lg:w-[272px] lg:shrink-0 lg:overflow-y-auto">

          {/* Income card */}
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="px-4 pt-4 pb-4">
              <div className="h-3 w-28 animate-pulse rounded bg-muted" />
              <div className="mt-2 h-8 w-36 animate-pulse rounded-lg bg-muted" />
              <div className="mt-3 h-3 w-24 animate-pulse rounded bg-muted" />
              <div className="mt-1.5 h-14 w-full animate-pulse rounded-xl bg-muted" />
            </div>
          </div>

          {/* Question card */}
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="px-4 pt-4 pb-4">
              <div className="h-3 w-36 animate-pulse rounded bg-muted" />
              <div className="mt-3 h-3.5 w-full animate-pulse rounded bg-muted" />
              <div className="mt-1.5 h-3.5 w-4/5 animate-pulse rounded bg-muted" />
              <div className="mt-3 h-10 w-full animate-pulse rounded-xl bg-muted" />
            </div>
          </div>

          {/* Category breakdown card */}
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="px-4 pt-4 pb-4">
              <div className="h-3 w-32 animate-pulse rounded bg-muted" />
              <div className="mt-3 mx-auto size-36 animate-pulse rounded-full bg-muted" />
              <div className="mt-4 space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="size-2.5 rounded-full bg-muted" />
                      <div className="h-2.5 w-20 animate-pulse rounded bg-muted" />
                    </div>
                    <div className="h-2.5 w-12 animate-pulse rounded bg-muted" />
                  </div>
                ))}
              </div>
            </div>
          </div>

        </aside>
      </div>
    </div>
  );
}
