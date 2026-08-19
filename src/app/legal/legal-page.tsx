import Link from "next/link";

/**
 * Shared shell for the Terms and Privacy routes.
 *
 * The content below describes what the application actually does today, drawn
 * from the code — it is deliberately NOT drafted as binding legal language,
 * and says so, because that needs a lawyer rather than an inference.
 */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-svh bg-white px-6 py-12 sm:px-8">
      <div className="mx-auto w-full max-w-[68ch]">
        <Link
          href="/login"
          className="text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Back to WAILTH
        </Link>

        <h1 className="mt-6 font-jakarta text-[28px] font-bold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="mt-1 text-[12px] text-muted-foreground">Last updated {updated}</p>

        <div className="mt-5 rounded-xl border border-border bg-muted/50 px-4 py-3">
          <p className="text-[12px] leading-relaxed text-foreground">
            <strong className="font-semibold">Pre-launch draft.</strong> WAILTH is in
            development and not yet offering services to the public. This page describes
            how the product currently handles data so that it is accurate rather than
            absent; it has not been reviewed by counsel and is not a binding agreement.
          </p>
        </div>

        <div className="mt-8 space-y-6 text-[14px] leading-relaxed text-foreground">
          {children}
        </div>
      </div>
    </main>
  );
}

export function Section({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-jakarta text-[16px] font-bold tracking-tight text-foreground">
        {heading}
      </h2>
      <div className="mt-2 space-y-2 text-muted-foreground">{children}</div>
    </section>
  );
}
