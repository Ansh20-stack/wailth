import Link from "next/link";

export const metadata = { title: "Not found | WAILTH" };

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-white px-8">
      <div className="w-full max-w-[42ch] text-center">
        <p className="font-jakarta text-[13px] font-medium uppercase tracking-widest text-muted-foreground">
          404
        </p>
        <h1 className="mt-2 font-jakarta text-[24px] font-bold tracking-tight text-foreground">
          That page doesn&apos;t exist
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          The link may be out of date, or the page may have moved.
        </p>
        <div className="mt-6 flex items-center justify-center gap-2">
          <Link
            href="/dashboard"
            className="rounded-xl bg-foreground px-3.5 py-2 text-[12px] font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
          >
            Go to dashboard
          </Link>
          <Link
            href="/portfolio"
            className="rounded-xl border border-border px-3.5 py-2 text-[12px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            View portfolio
          </Link>
        </div>
      </div>
    </main>
  );
}
