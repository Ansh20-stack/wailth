import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { aiConfig } from "./config";
import { getOpenAI } from "./providers/openai";
import { getAnthropic } from "./providers/anthropic";
import { getNim } from "./providers/nim";

const MAX_MEMORIES_PER_USER = 50;

export async function getUserMemories(userId: string): Promise<string[]> {
  const rows = await prisma.userMemory.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 20,
  });
  return rows.map((r) => `[${r.kind}] ${r.content}`);
}

const ExtractedSchema = z.array(
  z.object({
    kind: z.enum(["fact", "preference", "goal"]),
    content: z.string().min(4).max(300),
  }),
);

const EXTRACTION_PROMPT = `From this personal-finance conversation, extract durable facts about the user worth remembering for future sessions: financial facts (income, family, employer, loans), preferences (risk appetite, instrument preferences, communication style), and goals (targets, timelines).

Only include things the USER stated or clearly confirmed — not the advisor's suggestions. Skip anything transient (this month's numbers) or already obvious from their transaction data. Return a JSON array: [{"kind": "fact"|"preference"|"goal", "content": "..."}]. Return [] if nothing qualifies.`;

/** NIM path: deepseek-v3 with JSON-in-prompt (no response_format dependence). */
async function extractViaNim(transcript: string): Promise<unknown | null> {
  const nim = getNim();
  if (!nim) return null;
  const res = await nim.chat.completions.create({
    model: aiConfig.models.memory,
    max_tokens: 500,
    temperature: 0,
    messages: [
      {
        role: "system",
        content:
          EXTRACTION_PROMPT +
          '\nRespond with ONLY the JSON array — no prose, no code fences. Example: [{"kind":"goal","content":"..."}]',
      },
      { role: "user", content: transcript },
    ],
  });
  const text = res.choices[0]?.message?.content;
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced ? fenced[1] : text).trim();
  const start = candidate.indexOf("[");
  const end = candidate.lastIndexOf("]");
  return JSON.parse(start >= 0 && end > start ? candidate.slice(start, end + 1) : candidate);
}

async function extractViaOpenAI(transcript: string): Promise<unknown | null> {
  const openai = getOpenAI();
  if (!openai) return null;
  const res = await openai.chat.completions.create({
    model: aiConfig.models.memory,
    max_tokens: 500,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: EXTRACTION_PROMPT + '\nWrap the array as {"memories": [...]}.' },
      { role: "user", content: transcript },
    ],
  });
  const parsed = JSON.parse(res.choices[0]?.message?.content ?? "{}");
  return parsed.memories ?? [];
}

async function extractViaHaiku(transcript: string): Promise<unknown | null> {
  const anthropic = getAnthropic();
  if (!anthropic) return null;
  const res = await anthropic.messages.create({
    model: aiConfig.models.routerFallback,
    max_tokens: 500,
    system: EXTRACTION_PROMPT,
    tools: [
      {
        name: "save_memories",
        description: "Save the extracted memories.",
        strict: true,
        input_schema: {
          type: "object",
          properties: {
            memories: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  kind: { type: "string", enum: ["fact", "preference", "goal"] },
                  content: { type: "string" },
                },
                required: ["kind", "content"],
                additionalProperties: false,
              },
            },
          },
          required: ["memories"],
          additionalProperties: false,
        },
      },
    ],
    tool_choice: { type: "tool", name: "save_memories" },
    messages: [{ role: "user", content: transcript }],
  });
  const toolUse = res.content.find((b) => b.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") return null;
  return (toolUse.input as { memories?: unknown }).memories ?? [];
}

/**
 * Post-response memory extraction. Best-effort — errors are swallowed
 * (callers run this via after(), off the request path).
 */
export async function extractAndStoreMemories(
  userId: string,
  conversationId: string,
  userMessage: string,
  assistantReply: string,
): Promise<void> {
  try {
    const transcript = `User: ${userMessage}\n\nAdvisor: ${assistantReply.slice(0, 4000)}`;
    const raw = aiConfig.nimMode
      ? await extractViaNim(transcript)
      : ((await extractViaOpenAI(transcript)) ?? (await extractViaHaiku(transcript)));
    if (!raw) return;
    const memories = ExtractedSchema.parse(raw);
    if (memories.length === 0) return;

    const existing = await prisma.userMemory.findMany({
      where: { userId },
      select: { id: true, content: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });
    const known = new Set(existing.map((m) => m.content.toLowerCase().trim()));
    const fresh = memories.filter((m) => !known.has(m.content.toLowerCase().trim()));
    if (fresh.length === 0) return;

    await prisma.userMemory.createMany({
      data: fresh.map((m) => ({ userId, kind: m.kind, content: m.content, source: conversationId })),
    });

    // Evict oldest beyond the cap.
    const overflow = existing.length + fresh.length - MAX_MEMORIES_PER_USER;
    if (overflow > 0) {
      await prisma.userMemory.deleteMany({
        where: { id: { in: existing.slice(0, overflow).map((m) => m.id) } },
      });
    }
  } catch {
    // Memory extraction must never surface as a user-facing failure.
  }
}
