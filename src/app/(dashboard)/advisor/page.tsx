import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdvisorChat } from "@/components/advisor/chat";

export const metadata = { title: "AI Advisor | WAILTH" };

function AdvisorUnavailable() {
  return (
    <div className="flex h-svh min-h-0 w-full flex-1 items-center justify-center px-8">
      <div className="max-w-[44ch] rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="font-jakarta text-[18px] font-bold tracking-tight text-foreground">
          The advisor is offline
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          Your conversation store isn&apos;t reachable, so the advisor can&apos;t save or
          reload a chat. Your accounts, spending and portfolio pages are unaffected —
          they read from the account feed, not the database.
        </p>
        <div className="mt-5 flex items-center gap-2">
          <Link
            href="/advisor"
            className="rounded-xl bg-foreground px-3.5 py-2 text-[12px] font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
          >
            Try again
          </Link>
          <Link
            href="/portfolio"
            className="rounded-xl border border-border px-3.5 py-2 text-[12px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Go to portfolio
          </Link>
        </div>
      </div>
    </div>
  );
}

export default async function AdvisorPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; q?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;

  const { c, q } = await searchParams;

  // The advisor cannot run without the database: POST /api/chat persists a
  // Conversation before it streams a single token. So a failed read here is not
  // "history is empty", it means the feature is down — say so instead of
  // rendering a chat box that would fail on send, and instead of letting the
  // route throw a raw driver error at the user.
  let conversations;
  let activeId: string | null;
  let initialMessages;

  try {
    conversations = await prisma.conversation.findMany({
      where: { userId },
      orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
      take: 20,
      select: { id: true, title: true, agentKey: true, pinned: true, updatedAt: true },
    });

    activeId = c && conversations.some((conv) => conv.id === c) ? c : null;
    initialMessages = activeId
      ? await prisma.message.findMany({
          where: { conversationId: activeId },
          orderBy: { createdAt: "asc" },
          select: { id: true, role: true, content: true, toolCalls: true, viz: true },
        })
      : [];
  } catch (err) {
    console.error("[advisor] conversation store unreachable:", err);
    return <AdvisorUnavailable />;
  }

  return (
    // Cap the advisor at one viewport so the chat scrolls inside its own panel
    // (keeps the page from growing and stretching the sky background).
    <div className="flex h-svh min-h-0 w-full flex-1">
      <AdvisorChat
        // Remount on conversation switch — client state (messages, id) is
        // seeded from props at mount, so without a key change the old
        // conversation stays on screen after navigating.
        key={activeId ?? "new"}
        conversations={conversations.map((conv) => ({
          id: conv.id,
          title: conv.title ?? "Untitled",
          agentKey: conv.agentKey,
          pinned: conv.pinned,
        }))}
        initialConversationId={activeId}
        initialMessages={initialMessages.map((m) => ({
          id: m.id,
          role: m.role as "user" | "assistant",
          content: m.content,
          viz: (m.viz as import("@/lib/ai/types").VizPayload[] | null) ?? undefined,
          toolNames: Array.isArray(m.toolCalls)
            ? [...new Set((m.toolCalls as { name?: string }[]).map((t) => t.name).filter((n): n is string => Boolean(n)))]
            : undefined,
        }))}
        firstName={session.user.name?.split(" ")[0] ?? "there"}
        // Seeded from ?q= so a suggested question elsewhere lands in the composer
        initialInput={q}
      />
    </div>
  );
}
