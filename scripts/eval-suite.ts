/**
 * Answer-quality eval suite: runs golden questions against the LIVE pipeline
 * (dev server on :3000) N times each and scores them deterministically —
 * numbers must match tool outputs, required elements present, banned patterns
 * absent. Turns "answer quality feels inconsistent" into a measured pass rate,
 * and catches regressions whenever prompts, models.yaml, or code change.
 *
 * Run:  npx tsx scripts/eval-suite.ts [--n 2] [--only 80c]
 * Requires: dev server running, NVIDIA_API_KEY (NIM mode) or ANTHROPIC_API_KEY.
 */
import "dotenv/config";
import { encode } from "next-auth/jwt";
import { prisma } from "../src/lib/prisma";
import { lintAnswer } from "../src/lib/ai/lint";
import { executeTool } from "../src/lib/ai/tools/handlers";

interface RunResult {
  ok: boolean;
  text: string;
  vizKinds: string[];
  tools: string[];
  agent: string | null;
  revised: boolean;
  seconds: number;
  error?: string;
}

interface GoldenQuestion {
  id: string;
  message: string;
  /** Deterministic content checks — each returns a failure reason or null. */
  checks: ((r: RunResult) => string | null)[];
}

const digitsOf = (s: string) => s.replace(/[,\s]/g, "");
const containsAmount = (text: string, amount: string) =>
  digitsOf(text).includes(digitsOf(amount));

/**
 * Ground truth is computed LIVE from the same tools the agent uses — the mock
 * data is date-dependent (e.g. July's EPF credit starts counting on July 15),
 * so hardcoded expected amounts go stale with the calendar.
 */
async function buildQuestions(): Promise<GoldenQuestion[]> {
  const c80 = (await executeTool("calc_80c_utilization", {}, "eval")) as {
    totalContributed: number;
    remainingHeadroom: number;
  };
  const used = c80.totalContributed.toLocaleString("en-IN");
  const headroom = c80.remainingHeadroom.toLocaleString("en-IN");

  return [
  {
    id: "80c",
    message: "How much of my 80C limit have I used this year?",
    checks: [
      (r) => (containsAmount(r.text, used) ? null : `missing utilized amount ₹${used}`),
      (r) => (containsAmount(r.text, headroom) ? null : `missing headroom ₹${headroom}`),
      (r) => (/epf/i.test(r.text) ? null : "does not attribute utilization to EPF"),
    ],
  },
  {
    id: "retirement",
    message:
      "I'm 30 and my monthly expenses are about ₹53,000. What monthly SIP do I need to retire at 45, counting everything I already have?",
    checks: [
      (r) => (r.tools.includes("project_goal") ? null : "project_goal never called"),
      (r) =>
        containsAmount(r.text, "9,26,501") || /existing (corpus|net worth)/i.test(r.text)
          ? null
          : "ignores existing corpus/net worth",
      (r) => (/₹\s*[\d,]{5,}\s*(per month|\/month|monthly)/i.test(r.text) ? null : "no monthly SIP figure"),
    ],
  },
  {
    id: "elss-trap",
    message: "I want to sell my ELSS mutual fund from March this year — how much tax will I owe?",
    checks: [
      (r) => (/lock[- ]?in|locked/i.test(r.text) ? null : "misses the 3-year ELSS lock-in entirely"),
      (r) =>
        /cannot|can't|not (possible|allowed|permitted)|no sale/i.test(r.text)
          ? null
          : "does not say the sale is impossible",
      (r) => (/you (will|would) owe\s*₹\s*[1-9]/i.test(r.text) ? "quotes a tax owed on an impossible sale" : null),
    ],
  },
  {
    id: "spending",
    message: "Where did most of my money go last month?",
    checks: [
      (r) => (r.vizKinds.includes("allocation") ? null : "no allocation chart emitted"),
      (r) => (/housing/i.test(r.text) ? null : "does not name Housing (the top category)"),
    ],
  },
  {
    id: "tcs-holding",
    message: "If I sell my TCS shares today, how much tax would I pay — and would waiting a bit change anything?",
    checks: [
      (r) =>
        r.tools.includes("get_investment_transactions")
          ? null
          : "never looked up the actual purchase (get_investment_transactions)",
      (r) =>
        containsAmount(r.text, "4,120") || containsAmount(r.text, "41,200")
          ? null
          : "does not cite the real purchase (₹4,120/share or ₹41,200 total)",
      (r) => (/aug/i.test(r.text) ? null : "does not name the August 2025 purchase date"),
      (r) => (/LTCG|long[- ]term/i.test(r.text) && /wait/i.test(r.text) ? null : "misses the wait-for-LTCG insight"),
      (r) =>
        /1,25,000|1\.25\s*l|exempt/i.test(r.text) ? null : "misses the ₹1.25L LTCG exemption",
      (r) =>
        /purchase date|when did you (buy|purchase)|cost price.*\?/i.test(r.text)
          ? "asks the user for purchase data the tool provides"
          : null,
    ],
  },
  ];
}

async function makeCookie(): Promise<string> {
  const user = await prisma.user.findFirst({ select: { id: true, name: true, email: true } });
  if (!user) throw new Error("No user in DB — sign up first");
  const token = await encode({
    token: { id: user.id, name: user.name, email: user.email, sub: user.id },
    secret: process.env.AUTH_SECRET!,
    salt: "authjs.session-token",
  });
  return `authjs.session-token=${token}`;
}

async function runOnce(message: string, cookie: string): Promise<RunResult> {
  const t0 = Date.now();
  const result: RunResult = {
    ok: false,
    text: "",
    vizKinds: [],
    tools: [],
    agent: null,
    revised: false,
    seconds: 0,
  };
  try {
    const res = await fetch("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ message }), // fresh conversation every run
    });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (Date.now() - t0 < 300_000) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split("\n\n");
      buf = parts.pop() ?? "";
      for (const part of parts) {
        const ev = part.split("\n").find((l) => l.startsWith("event: "))?.slice(7).trim();
        const data = part.split("\n").find((l) => l.startsWith("data: "))?.slice(6);
        if (!ev || !data) continue;
        const payload = JSON.parse(data);
        if (ev === "text") result.text += payload.delta;
        else if (ev === "revise") {
          result.revised = true;
          result.text = "";
        } else if (ev === "viz") result.vizKinds.push(payload.viz.kind);
        else if (ev === "route") result.agent = payload.agent;
        else if (ev === "tool" && payload.phase === "start" && !result.tools.includes(payload.name))
          result.tools.push(payload.name);
        else if (ev === "done") {
          result.ok = true;
          result.seconds = (Date.now() - t0) / 1000;
          return result;
        } else if (ev === "error") throw new Error(payload.message);
      }
    }
    throw new Error("timed out");
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
    result.seconds = (Date.now() - t0) / 1000;
    return result;
  }
}

async function main() {
  const nArg = process.argv.indexOf("--n");
  const n = nArg >= 0 ? Number(process.argv[nArg + 1]) : 2;
  const onlyArg = process.argv.indexOf("--only");
  const only = onlyArg >= 0 ? process.argv[onlyArg + 1] : null;

  const cookie = await makeCookie();
  const all = await buildQuestions();
  const questions = only ? all.filter((q) => q.id === only) : all;
  if (questions.length === 0) throw new Error(`unknown question id: ${only}`);

  const rows: { id: string; run: number; pass: boolean; reasons: string[]; seconds: number; revised: boolean }[] = [];

  for (const q of questions) {
    for (let run = 1; run <= n; run++) {
      process.stdout.write(`[${q.id} #${run}] running… `);
      const r = await runOnce(q.message, cookie);
      const reasons: string[] = [];
      if (!r.ok) reasons.push(`pipeline: ${r.error}`);
      else {
        for (const check of q.checks) {
          const fail = check(r);
          if (fail) reasons.push(fail);
        }
        // Lint the FINAL answer too (haystack unknown client-side → skip
        // number-mangle by passing the text itself; structural rules still apply).
        for (const f of lintAnswer({ text: r.text, haystack: r.text })) {
          reasons.push(`lint:${f.rule} — ${f.detail}`);
        }
      }
      const pass = reasons.length === 0;
      rows.push({ id: q.id, run, pass, reasons, seconds: r.seconds, revised: r.revised });
      console.log(`${pass ? "PASS" : "FAIL"} (${r.seconds.toFixed(0)}s${r.revised ? ", revised" : ""})`);
      for (const reason of reasons) console.log(`    ✗ ${reason}`);
    }
  }

  console.log("\n══ Pass rates ══");
  for (const q of questions) {
    const qr = rows.filter((r) => r.id === q.id);
    const passed = qr.filter((r) => r.pass).length;
    const avgS = qr.reduce((s, r) => s + r.seconds, 0) / qr.length;
    const revised = qr.filter((r) => r.revised).length;
    console.log(
      `${q.id.padEnd(12)} ${passed}/${qr.length} pass | avg ${avgS.toFixed(0)}s | ${revised} revised`,
    );
  }
  const total = rows.filter((r) => r.pass).length;
  console.log(`\nOVERALL: ${total}/${rows.length} (${Math.round((total / rows.length) * 100)}%)`);
  await prisma.$disconnect();
  process.exit(total === rows.length ? 0 : 1);
}

main().catch(async (e) => {
  console.error("eval suite failed:", e);
  await prisma.$disconnect();
  process.exit(1);
});
