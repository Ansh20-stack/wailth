import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdvisorChat } from "@/components/advisor/chat";

export const metadata = { title: "AI Advisor | WAILTH" };

export default async function AdvisorPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;

  const { c } = await searchParams;

  const conversations = await prisma.conversation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 20,
    select: { id: true, title: true, agentKey: true, updatedAt: true },
  });

  const activeId = c && conversations.some((conv) => conv.id === c) ? c : null;
  const initialMessages = activeId
    ? await prisma.message.findMany({
        where: { conversationId: activeId },
        orderBy: { createdAt: "asc" },
        select: { id: true, role: true, content: true, toolCalls: true, viz: true },
      })
    : [];

  return (
    <div className="flex min-h-0 w-full flex-1">
      <AdvisorChat
        // Remount on conversation switch — client state (messages, id) is
        // seeded from props at mount, so without a key change the old
        // conversation stays on screen after navigating.
        key={activeId ?? "new"}
        conversations={conversations.map((conv) => ({
          id: conv.id,
          title: conv.title ?? "Untitled",
          agentKey: conv.agentKey,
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
      />
    </div>
  );
}
