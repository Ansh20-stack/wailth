import { after } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ChatRequestSchema } from "@/lib/schemas/chat";
import { aiConfig } from "@/lib/ai/config";
import { runPipeline } from "@/lib/ai/orchestrator";
import { extractAndStoreMemories } from "@/lib/ai/memory";
import { consolidateVizzes } from "@/lib/ai/viz";
import { acquireTurn } from "@/lib/ai/request-limits";
import type { StreamEvent } from "@/lib/ai/types";

export const runtime = "nodejs";
// Measured turns run 60-180s on the free NIM tier, and a draft that trips the
// linter does two synthesis passes. 120s truncated the long tail; 300s matches
// the eval harness's own tolerance (scripts/eval-suite.ts). Vercel Hobby clamps
// this to 60s regardless — see the deploy notes in ARCHITECTURE.md.
export const maxDuration = 300;

const HISTORY_LIMIT = 30;

function sse(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(req: Request) {
  // ── Orchestration & authentication gate ────────────────────────────────────
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!aiConfig.synthesisReady()) {
    return Response.json(
      {
        error: aiConfig.nimMode
          ? "AI advisor is not configured (NIM_MODE=true but NVIDIA_API_KEY missing)."
          : "AI advisor is not configured (ANTHROPIC_API_KEY missing).",
      },
      { status: 503 },
    );
  }

  // ── Per-user rate + concurrency limit ──────────────────────────────────────
  // A turn fans out to many upstream LLM calls; cap how fast one user can spend.
  const limit = acquireTurn(userId);
  if (!limit.ok) {
    return Response.json(
      {
        error:
          limit.reason === "concurrency"
            ? "You already have a question in progress. Please wait for it to finish."
            : "Too many requests — please slow down for a moment.",
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 5) } },
    );
  }
  // From here on, EVERY exit path must call limit.release().

  const body = await req.json().catch(() => null);
  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    limit.release();
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const { conversationId, message } = parsed.data;

  // Load or create the conversation — always ownership-checked.
  let conversation = conversationId
    ? await prisma.conversation.findFirst({ where: { id: conversationId, userId } })
    : null;
  if (conversationId && !conversation) {
    limit.release();
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }
  conversation ??= await prisma.conversation.create({
    data: { userId, title: message.slice(0, 80) },
  });
  const convId = conversation.id;

  const priorMessages = await prisma.message.findMany({
    where: { conversationId: convId },
    orderBy: { createdAt: "desc" },
    take: HISTORY_LIMIT,
  });
  const history = priorMessages
    .reverse()
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  await prisma.message.create({
    data: { conversationId: convId, role: "user", content: message },
  });

  const userName = session.user?.name ?? null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // enqueue throws once the client disconnects — that must not crash the
      // pipeline drive-loop (or worse, trigger the catch-block persistence a
      // second time after the message was already saved).
      const send = (event: StreamEvent) => {
        try {
          controller.enqueue(sse(event.type, event));
        } catch {
          /* client gone — keep finishing server-side work */
        }
      };
      let partialText = "";
      let persisted = false;
      try {
        const pipeline = runPipeline(
          { userId, conversationId: convId, message, history },
          userName,
          req.signal,
        );

        // Drive the generator manually so we can capture its return value.
        let step = await pipeline.next();
        while (!step.done) {
          const event = step.value;
          if (event.type === "text") partialText += event.delta;
          // A rejected draft must not leak into the abort-persistence path.
          if (event.type === "revise") partialText = "";
          send(event);
          step = await pipeline.next();
        }
        const { synthesis, agentKey, tracer, vizzes: allVizzes } = step.value;

        // The synthesis loop can (rarely) exhaust its tool-iteration budget or
        // otherwise terminate without producing user-facing text. Treat that
        // as a real failure — never silently persist and "complete" an empty
        // answer, which looks like the app hung with no feedback at all.
        if (!synthesis.text.trim()) {
          await tracer.flush();
          send({
            type: "error",
            message: "The advisor couldn't produce an answer for that question. Please try rephrasing or ask again.",
          });
          controller.close();
          return;
        }

        const vizzes = consolidateVizzes(allVizzes);
        const assistantMessage = await prisma.message.create({
          data: {
            conversationId: convId,
            role: "assistant",
            content: synthesis.text,
            toolCalls: synthesis.toolCalls.length > 0 ? JSON.parse(JSON.stringify(synthesis.toolCalls)) : undefined,
            viz: vizzes.length > 0 ? JSON.parse(JSON.stringify(vizzes)) : undefined,
          },
        });
        persisted = true;
        await prisma.conversation.update({
          where: { id: convId },
          data: { agentKey, updatedAt: new Date() },
        });

        send({ type: "done", conversationId: convId, messageId: assistantMessage.id });

        // Post-response work — never blocks the stream close.
        after(async () => {
          await tracer.flush();
          await extractAndStoreMemories(userId, convId, message, synthesis.text);
        });
      } catch (err) {
        // Client abort: persist whatever streamed; other errors: user-safe event.
        if (partialText && !persisted) {
          await prisma.message
            .create({
              data: { conversationId: convId, role: "assistant", content: partialText },
            })
            .catch(() => {});
        }
        if (!req.signal.aborted) {
          console.error("[/api/chat]", err);
          send({
            type: "error",
            message: "Something went wrong while generating advice. Please try again.",
          });
        }
      } finally {
        // Runs on every exit of the streaming body — normal completion, the
        // empty-synthesis early return, thrown errors, and client abort — so
        // the concurrency slot is always freed exactly once.
        limit.release();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      // Client disconnected before the stream finished draining.
      limit.release();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
