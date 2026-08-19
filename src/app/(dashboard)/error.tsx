"use client";

import { useEffect } from "react";

/**
 * Error boundary for every authenticated surface. Without it, a throw in the
 * dashboard, spending or portfolio page renders Next's bare "Application
 * error" screen — the advisor page has its own graceful state, these did not.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[dashboard] render failed:", error);
  }, [error]);

  return (
    <div className="flex min-h-svh w-full flex-1 items-center justify-center px-8">
      <div className="max-w-[46ch] rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="font-jakarta text-[18px] font-bold tracking-tight text-foreground">
          This page couldn&apos;t load
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          Something went wrong while assembling your figures. Your data is
          unaffected — nothing here writes to your accounts.
        </p>
        <div className="mt-5 flex items-center gap-2">
          <button
            onClick={reset}
            className="rounded-xl bg-foreground px-3.5 py-2 text-[12px] font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
          >
            Try again
          </button>
          <a
            href="/dashboard"
            className="rounded-xl border border-border px-3.5 py-2 text-[12px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Back to dashboard
          </a>
        </div>
        {error.digest && (
          <p className="mt-4 text-[11px] text-muted-foreground">
            Reference: {error.digest}
          </p>
        )}
      </div>
    </div>
  );
}
