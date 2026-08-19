"use server";

import { revalidatePath } from "next/cache";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type ActionResult = { success?: true; error?: string };

export async function deleteConversationAction(
  conversationId: string,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not authenticated" };

  // Ownership-scoped delete: the userId guard means a user can only delete
  // their own conversations. Messages cascade; pipeline traces are set null.
  await prisma.conversation.deleteMany({
    where: { id: conversationId, userId: session.user.id },
  });

  revalidatePath("/advisor");
  return { success: true };
}

export async function renameConversationAction(
  conversationId: string,
  title: string,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not authenticated" };

  const trimmed = title.trim();
  if (!trimmed) return { error: "Title cannot be empty" };

  // Ownership-scoped update; updateMany avoids a separate ownership fetch.
  await prisma.conversation.updateMany({
    where: { id: conversationId, userId: session.user.id },
    data: { title: trimmed.slice(0, 120) },
  });

  revalidatePath("/advisor");
  return { success: true };
}

export async function setConversationPinnedAction(
  conversationId: string,
  pinned: boolean,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not authenticated" };

  await prisma.conversation.updateMany({
    where: { id: conversationId, userId: session.user.id },
    data: { pinned },
  });

  revalidatePath("/advisor");
  return { success: true };
}
