/** Temp: timed E2E of the retirement question — measures latency + checks narration is gone. */
import "dotenv/config";
import { encode } from "next-auth/jwt";
import { prisma } from "../src/lib/prisma";

const BANNED = [
  "let me", "now i'll", "first i'll", "i have everything", "time to ", "i'm checking",
  "one moment", "pull everything together", "now let me", "good.",
];

async function main() {
  const user = await prisma.user.findFirst({ select: { id: true, name: true, email: true } });
  if (!user) throw new Error("No user in DB");
  const token = await encode({
    token: { id: user.id, name: user.name, email: user.email, sub: user.id },
    secret: process.env.AUTH_SECRET!,
    salt: "authjs.session-token",
  });

  const t0 = Date.now();
  const res = await fetch("http://localhost:3000/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: `authjs.session-token=${token}` },
    body: JSON.stringify({
      message: "I'm 30 years old. Can I retire by 45, and what do I need to change about my savings to get there?",
    }),
  });
  if (!res.ok || !res.body) throw new Error(await res.text());

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let text = "";
  let firstTextAt = 0;
  const toolRounds: string[] = [];

  while (Date.now() - t0 < 240_000) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split("\n\n");
    buf = parts.pop() ?? "";
    for (const part of parts) {
      const ev = part.split("\n").find((l) => l.startsWith("event: "))?.slice(7).trim();
      const data = part.split("\n").find((l) => l.startsWith("data: "))?.slice(6);
      if (!ev || !data) continue;
      if (ev === "text") {
        if (!firstTextAt) firstTextAt = Date.now();
        text += JSON.parse(data).delta;
      } else if (ev === "tool") {
        const p = JSON.parse(data);
        if (p.phase === "start") toolRounds.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${p.name}`);
      } else if (ev === "done" || ev === "error") {
        const total = (Date.now() - t0) / 1000;
        console.log(`\n=== ${ev.toUpperCase()} ===`);
        console.log(`total: ${total.toFixed(1)}s | first text at: ${firstTextAt ? ((firstTextAt - t0) / 1000).toFixed(1) : "-"}s | chars: ${text.length}`);
        console.log("tool starts:", toolRounds.join(" | "));
        const lower = text.toLowerCase();
        const hits = BANNED.filter((b) => lower.includes(b));
        console.log(hits.length === 0 ? "✓ no narration phrases" : `✗ narration found: ${hits.join(", ")}`);
        console.log("\n--- first 800 chars ---\n" + text.slice(0, 800));
        await prisma.$disconnect();
        process.exit(0);
      }
    }
  }
  console.log("(timed out)", text.slice(0, 300));
  await prisma.$disconnect();
  process.exit(1);
}
main().catch(async (e) => { console.error("FAILED:", e); await prisma.$disconnect(); process.exit(1); });
