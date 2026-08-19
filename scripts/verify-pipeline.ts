/**
 * Stage-isolated verification for the AI pipeline (no API keys required).
 * Run: npx tsx scripts/verify-pipeline.ts
 */
import "dotenv/config";
import assert from "node:assert";
import { compareTaxRegimes, calcCapitalGainsTax } from "../src/lib/ai/tools/tax";
import { projectGoal, sipFutureValue } from "../src/lib/ai/tools/goals";
import { route } from "../src/lib/ai/router";
import { chunkMarkdown } from "../src/lib/ai/rag/chunking";
import { toolsFor } from "../src/lib/ai/tools";
import { AGENTS } from "../src/lib/ai/agents";
import { aiConfig } from "../src/lib/ai/config";
import { createLimitedFetch } from "../src/lib/ai/nim-limiter";
import { toOpenAITool } from "../src/lib/ai/synthesis";
import { parseTavilyResponse } from "../src/lib/ai/providers/tavily";
import { currentEmbeddingModel } from "../src/lib/ai/rag/embeddings";
import { groundingAvailable, shouldGround } from "../src/lib/ai/grounding";
import { buildViz, consolidateVizzes } from "../src/lib/ai/viz";
import { lintAnswer } from "../src/lib/ai/lint";
import { acquireTurn, __resetLimits } from "../src/lib/ai/request-limits";
import { buildLockInFacts } from "../src/lib/ai/lockin";
import { compareToIndex } from "../src/lib/benchmark";
import {
  getInvestmentTransactions,
  getTransactions,
  getNetWorth,
  getNetWorthHistory,
  currentMonth,
} from "../src/lib/financial-data";

let passed = 0;
function check(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed++;
      console.log(`  ✓ ${name}`);
    })
    .catch((err) => {
      console.error(`  ✗ ${name}: ${err.message}`);
      process.exitCode = 1;
    });
}

async function main() {
  console.log("Tax calculators:");
  await check("equity LTCG ₹2L → ₹9,375 + cess", () => {
    const r = calcCapitalGainsTax({ assetType: "equity", gain: 200_000, holdingMonths: 18 });
    assert.equal(r.classification, "LTCG");
    assert.equal(r.taxableGain, 75_000);
    assert.equal(r.tax, Math.round(75_000 * 0.125 * 1.04)); // 9750 incl. cess
  });
  await check("equity STCG taxed at 20%", () => {
    const r = calcCapitalGainsTax({ assetType: "equity", gain: 100_000, holdingMonths: 6 });
    assert.equal(r.classification, "STCG");
    assert.equal(r.tax, Math.round(100_000 * 0.2 * 1.04));
  });
  await check("new regime: ₹12.75L salaried → zero tax (87A)", () => {
    const r = compareTaxRegimes({ grossIncome: 1_275_000, isSalaried: true });
    assert.equal(r.new.totalTax, 0);
  });
  await check("new regime: ₹20L salaried → slab math", () => {
    const r = compareTaxRegimes({ grossIncome: 2_000_000, isSalaried: true });
    // taxable 19.25L: 4L@0 + 4L@5% (20k) + 4L@10% (40k) + 4L@15% (60k) + 3.25L@20% (65k) = 1.85L
    assert.equal(r.new.taxableIncome, 1_925_000);
    assert.equal(r.new.totalTax, Math.round(185_000 * 1.04));
  });
  await check("old regime beats new only with heavy deductions", () => {
    const light = compareTaxRegimes({ grossIncome: 1_500_000, deduction80C: 150_000 });
    assert.equal(light.recommended, "new");
    const heavy = compareTaxRegimes({
      grossIncome: 1_500_000,
      deduction80C: 150_000,
      deduction80D: 75_000,
      otherDeductions: 400_000, // HRA + home-loan interest
    });
    assert.equal(heavy.recommended, "old");
  });

  console.log("Goal math:");
  await check("SIP FV: ₹10k @12% for 10y ≈ ₹23.2L", () => {
    const fv = sipFutureValue(10_000, 12, 10);
    assert.ok(fv > 2_250_000 && fv < 2_350_000, `got ${Math.round(fv)}`);
  });
  await check("retirement projection returns required SIP", () => {
    const r = projectGoal({ kind: "retirement", years: 20, annualExpenses: 1_200_000, currentCorpus: 5_000_000 });
    assert.ok("requiredMonthlySip" in r && r.requiredMonthlySip! > 0);
    assert.ok(r.inflatedTarget! > 25 * 1_200_000);
  });

  console.log("Router degradation (no GEMINI/ANTHROPIC keys → keyword tier):");
  await check("ELSS/80C question → investment", async () => {
    const r = await route("Should I do ELSS or PPF for my 80C limit?", []);
    assert.equal(r.decision.agent, "investment");
    console.log(`      provider: ${r.provider}`);
  });
  await check("spending question → spending", async () => {
    const r = await route("What did I spend on subscriptions last month?", []);
    assert.equal(r.decision.agent, "spending");
  });
  await check("retirement question → forecasting", async () => {
    const r = await route("Can I retire in 15 years?", []);
    assert.equal(r.decision.agent, "forecasting");
  });
  await check("market question sets needsWebGrounding", async () => {
    const r = await route("Is the market at an all-time high today?", []);
    assert.equal(r.decision.needsWebGrounding, true);
  });

  console.log("Chunking:");
  await check("markdown splits on ## with doc-title prefix", () => {
    const chunks = chunkMarkdown("Test Doc", "# Test Doc\n\n## Alpha\n\n" + "a".repeat(200) + "\n\n## Beta\n\n" + "b".repeat(200));
    assert.equal(chunks.length, 2);
    assert.ok(chunks[0].content.startsWith("Test Doc > Alpha"));
  });

  console.log("Tool subsets (cache stability):");
  await check("subsets are sorted and stable", () => {
    for (const agent of ["forecasting", "investment", "spending", "general"] as const) {
      const names = toolsFor(agent).map((t) => t.name);
      assert.deepEqual(names, [...names].sort(), `${agent} subset not sorted`);
      assert.ok(names.length > 0);
    }
  });
  await check("agent prompts are static strings", () => {
    for (const agent of Object.values(AGENTS)) {
      assert.ok(agent.systemPrompt.length > 500);
      assert.ok(!agent.systemPrompt.includes("${"), "interpolation found in system prompt");
    }
  });

  console.log(`NIM mode (${aiConfig.nimMode ? "ON" : "OFF"}):`);
  await check("models.yaml profile resolution", () => {
    if (aiConfig.nimMode) {
      assert.equal(aiConfig.models.router, "deepseek-ai/deepseek-v4-flash");
      assert.equal(aiConfig.models.context, "deepseek-ai/deepseek-v4-flash");
      assert.equal(currentEmbeddingModel(), "nvidia/nv-embed-v1");
      assert.equal(aiConfig.models.agents.spending, "deepseek-ai/deepseek-v4-flash");
      assert.equal(aiConfig.models.agents.investment, "deepseek-ai/deepseek-v4-flash");
      assert.equal(aiConfig.nim.baseUrl, "https://integrate.api.nvidia.com/v1");
      assert.equal(aiConfig.nim.rateLimitRpm, 40);
    } else {
      assert.equal(aiConfig.models.router, "gemini-2.5-flash-lite");
      assert.equal(currentEmbeddingModel(), "text-embedding-3-small");
      assert.equal(aiConfig.models.agents.spending, "claude-opus-4-8");
    }
  });

  await check("Anthropic→OpenAI tool conversion (all tools, all agents)", () => {
    for (const tool of toolsFor("general")) {
      const converted = toOpenAITool(tool);
      assert.equal(converted.type, "function");
      assert.equal(converted.function.name, tool.name);
      const params = converted.function.parameters as { type: string; additionalProperties: boolean };
      assert.equal(params.type, "object");
      assert.equal(params.additionalProperties, false);
    }
  });

  await check("Tavily response parser", () => {
    const parsed = parseTavilyResponse({
      answer: "Nifty 50 closed at 26,100 today.",
      results: [
        { title: "NSE India", url: "https://nseindia.com/x", content: "Nifty 50 index data..." },
        { title: "Moneycontrol", url: "https://moneycontrol.com/y", content: "Markets rallied..." },
        { title: "Dup", url: "https://nseindia.com/x", content: "duplicate url" },
      ],
    });
    assert.ok(parsed);
    assert.ok(parsed.text.includes("26,100"));
    assert.equal(parsed.citations.length, 2); // deduped
    assert.equal(parseTavilyResponse({}), null); // empty → null
  });

  await check("shouldGround degrades without a search key", () => {
    // No TAVILY/PERPLEXITY key in this environment → grounding must be off
    // for every agent, including investment's always-on NIM rule.
    if (!groundingAvailable()) {
      for (const agent of ["forecasting", "investment", "spending", "general"] as const) {
        assert.equal(
          shouldGround(agent, { agent, entities: [], needsWebGrounding: true }),
          false,
        );
      }
    }
  });

  await check("rate limiter: bursts within budget go through immediately", async () => {
    const starts: number[] = [];
    const fakeFetch = (async () => {
      starts.push(Date.now());
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    const realFetch = globalThis.fetch;
    globalThis.fetch = fakeFetch;
    try {
      const limited = createLimitedFetch(40); // full minute budget available
      await Promise.all([limited("http://x"), limited("http://x"), limited("http://x")]);
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.equal(starts.length, 3);
    const span = starts[2] - starts[0];
    assert.ok(span < 500, `burst of 3 should be near-instant, spanned ${span}ms`);
  });

  await check("rate limiter: queues once the window saturates", async () => {
    const starts: number[] = [];
    const fakeFetch = (async () => {
      starts.push(Date.now());
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    const realFetch = globalThis.fetch;
    globalThis.fetch = fakeFetch;
    try {
      // limit 2 per 1s window: req 1+2 instant, req 3 waits ~1s
      const limited = createLimitedFetch(2, 1000);
      await Promise.all([limited("http://x"), limited("http://x"), limited("http://x")]);
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.equal(starts.length, 3);
    assert.ok(starts[1] - starts[0] < 300, "first two should be immediate");
    assert.ok(starts[2] - starts[0] >= 900, `third should wait for the window, waited ${starts[2] - starts[0]}ms`);
  });

  await check("rate limiter retries 429 and 503 then succeeds", async () => {
    let calls = 0;
    const fakeFetch = (async () => {
      calls++;
      if (calls === 1) return new Response("rate limited", { status: 429, headers: { "retry-after": "0" } });
      if (calls === 2)
        return new Response("ResourceExhausted: All workers are busy", {
          status: 503,
          headers: { "retry-after": "0" },
        });
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    const realFetch = globalThis.fetch;
    globalThis.fetch = fakeFetch;
    try {
      const limited = createLimitedFetch(6000);
      const res = await limited("http://x");
      assert.equal(res.status, 200);
      assert.equal(calls, 3);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  console.log("Viz building:");
  await check("spending_by_category → allocation (top-8 + Other)", () => {
    const categories = Array.from({ length: 10 }, (_, i) => ({
      category: `Cat${i}`,
      total: 1000 - i * 50,
      percentage: 10,
    }));
    const viz = buildViz("get_spending_by_category", { month: "2026-07", categories });
    assert.ok(viz && viz.kind === "allocation");
    assert.equal(viz.items.length, 9); // 8 + Other
    assert.equal(viz.items[8].label, "Other");
    assert.equal(viz.items[8].value, 1000 - 8 * 50 + (1000 - 9 * 50));
  });
  await check("monthly_history → income_expense", () => {
    const viz = buildViz("get_monthly_history", [
      { month: "2026-06", label: "Jun 26", income: 85000, expenses: 59000 },
      { month: "2026-07", label: "Jul 26", income: 88600, expenses: 53419 },
    ]);
    assert.ok(viz && viz.kind === "income_expense");
    assert.equal(viz.months.length, 2);
  });
  await check("net_worth → trend; 80C → gauge; regimes → compare", () => {
    const trend = buildViz("get_net_worth", {
      netWorth: 926501,
      history: [
        { label: "Aug 25", value: 423000 },
        { label: "Jul 26", value: 926501 },
      ],
    });
    assert.ok(trend && trend.kind === "trend" && trend.points.length === 2);

    const gauge = buildViz("calc_80c_utilization", {
      limit: 150000,
      deductionUsable: 15300,
      remainingHeadroom: 134700,
    });
    assert.ok(gauge && gauge.kind === "limit_gauge" && gauge.used === 15300);

    const cmp = buildViz("compare_tax_regimes", {
      old: { totalTax: 120000 },
      new: { totalTax: 60000 },
      recommended: "new",
    });
    assert.ok(cmp && cmp.kind === "regime_compare" && cmp.recommended === "new");
  });
  await check("non-chartable + malformed inputs → null (never throws)", () => {
    assert.equal(buildViz("get_transactions", [{ merchant: "x" }]), null);
    assert.equal(buildViz("get_spending_by_category", { categories: "nope" }), null);
    assert.equal(buildViz("get_net_worth", { history: [{ label: "one", value: 1 }] }), null); // <2 points
    assert.equal(buildViz("calc_80c_utilization", {}), null);
  });
  await check("consolidateVizzes dedupes by kind (last wins) and caps at 3", () => {
    const g1 = buildViz("calc_80c_utilization", { limit: 150000, deductionUsable: 10000 })!;
    const g2 = buildViz("calc_80c_utilization", { limit: 150000, deductionUsable: 15300 })!;
    const t = buildViz("get_net_worth", { history: [{ label: "a", value: 1 }, { label: "b", value: 2 }] })!;
    const c = buildViz("compare_tax_regimes", { old: { totalTax: 1 }, new: { totalTax: 2 }, recommended: "old" })!;
    const a = buildViz("get_spending_by_category", {
      month: "m",
      categories: [{ category: "Groceries", total: 100, percentage: 100 }],
    })!;
    const out = consolidateVizzes([g1, t, g2, c, a]);
    assert.equal(out.length, 3); // capped
    const gauge = out.find((v) => v.kind === "limit_gauge");
    assert.ok(gauge && gauge.kind === "limit_gauge" && gauge.used === 15300); // last won
  });

  console.log("Answer linter:");
  await check("flags every observed failure mode", () => {
    const bad =
      "Here's the revised answer, followed by a corrected tool call. " +
      "ERROR IN PROJECTING GOAL: run get_detailed_expense_breakdown() for insights. " +
      "Await tool resolution — once the project_retirement_corpus tool is accessible we'll revisit. " +
      "Your income is ₹88,60,000. Average (粗略): decent. " +
      "Please respond with the following: Actual Gain: ₹_____";
    const findings = lintAnswer({ text: bad, haystack: '{"totalIncome":88600}' });
    const rules = new Set(findings.map((f) => f.rule));
    for (const expected of ["narration", "plumbing", "tool-mention", "form", "language", "number-mangle"]) {
      assert.ok(rules.has(expected), `missing rule: ${expected}`);
    }
  });
  await check("passes a good answer untouched", () => {
    const good =
      "Based on your financial data, you've used ₹15,300 of your ₹1,50,000 Section 80C limit this FY — " +
      "all from EPF employee contributions (₹5,100/month for April–June). That leaves ₹1,34,700 of headroom. " +
      "**Recommendation:** an ELSS SIP of ₹16,900/month over the remaining 8 months would use it fully. " +
      "Let me know if you'd like the regime comparison.";
    const findings = lintAnswer({
      text: good,
      haystack: '{"deductionUsable":15300,"limit":150000,"remainingHeadroom":134700}',
    });
    assert.deepEqual(findings, []);
  });
  await check("mandatory figure: flags a computed SIP dropped from the answer", () => {
    const text = "You need a significant monthly investment to reach your goal. Start soon.";
    const missing = lintAnswer({
      text,
      haystack: "{}",
      mustInclude: [{ label: "required monthly SIP", value: 65469 }],
    });
    assert.ok(missing.some((f) => f.rule === "missing-figure"), "dropped SIP not flagged");
    // Present in grouped OR plain form → no finding
    const ok1 = lintAnswer({ text: "Invest ₹65,469 per month.", haystack: "{}", mustInclude: [{ label: "SIP", value: 65469 }] });
    const ok2 = lintAnswer({ text: "Invest 65469 monthly.", haystack: "{}", mustInclude: [{ label: "SIP", value: 65469 }] });
    assert.ok(!ok1.some((f) => f.rule === "missing-figure"), "grouped form falsely flagged");
    assert.ok(!ok2.some((f) => f.rule === "missing-figure"), "plain form falsely flagged");
  });
  await check("mangle detector: x100 flagged, legit derived numbers not", () => {
    const hay = '{"totalIncome":88600,"totalExpenses":53419}';
    const mangled = lintAnswer({ text: "Income: ₹88,60,000", haystack: hay });
    assert.ok(mangled.some((f) => f.rule === "number-mangle"), "x100 mangle not flagged");
    // 35,181 is derived (88,600 − 53,419) and appears nowhere in the haystack — must NOT flag
    const derived = lintAnswer({ text: "You save ₹35,181 monthly.", haystack: hay });
    assert.ok(!derived.some((f) => f.rule === "number-mangle"), "derived number falsely flagged");
  });

  console.log("Lock-in pre-computation:");
  await check("flags locked ELSS on a relevant sell question, scopes out others", async () => {
    const elss = await buildLockInFacts("should I sell my ELSS fund?");
    assert.ok(elss && /LOCKED/.test(elss) && /impossible/i.test(elss), "ELSS lock not flagged");
    assert.equal(await buildLockInFacts("should I sell my TCS shares?"), null, "unrelated instrument leaked");
    assert.equal(await buildLockInFacts("how is my portfolio?"), null, "non-sell question triggered lock-in");
  });

  console.log("Request limits:");
  await check("blocks a 3rd concurrent turn, frees on release", () => {
    __resetLimits();
    const a = acquireTurn("u1");
    const b = acquireTurn("u1");
    assert.ok(a.ok && b.ok, "first two concurrent turns allowed");
    const c = acquireTurn("u1");
    assert.ok(!c.ok && c.reason === "concurrency", "3rd concurrent blocked");
    a.release();
    const d = acquireTurn("u1"); // slot freed
    assert.ok(d.ok, "turn allowed after release");
    b.release();
    d.release();
  });
  await check("rate-limits after 12 turns/min with Retry-After", () => {
    __resetLimits();
    for (let i = 0; i < 12; i++) acquireTurn("u2").release(); // 12 quick turns
    const blocked = acquireTurn("u2");
    assert.ok(!blocked.ok && blocked.reason === "rate", "13th turn rate-limited");
    assert.ok((blocked.retryAfter ?? 0) > 0, "retryAfter set");
  });
  await check("per-user isolation — one user's cap doesn't affect another", () => {
    __resetLimits();
    for (let i = 0; i < 12; i++) acquireTurn("heavy").release();
    assert.ok(!acquireTurn("heavy").ok, "heavy user blocked");
    assert.ok(acquireTurn("light").ok, "different user unaffected");
  });
  await check("release is idempotent (double-fire safe)", () => {
    __resetLimits();
    const t = acquireTurn("u3");
    t.release();
    t.release(); // must not double-decrement
    const [a, b] = [acquireTurn("u3"), acquireTurn("u3")];
    assert.ok(a.ok && b.ok, "two slots available, not three");
    assert.ok(!acquireTurn("u3").ok, "third still blocked");
    a.release();
    b.release();
  });

  console.log("Benchmark comparison:");
  await check("replays contributions at each month's close, not a lump sum", () => {
    // 12k at 100 buys 120 units; 12k at 120 buys 100. 220 units x 120 = 26,400.
    // A naive lump-sum model would instead show 24,000 x (120/100) = 28,800.
    const closes = new Map([
      ["2026-01", 100],
      ["2026-02", 120],
    ]);
    const got = compareToIndex(
      [
        { date: new Date("2026-01-10T00:00:00Z"), amount: 12_000 },
        { date: new Date("2026-02-10T00:00:00Z"), amount: 12_000 },
      ],
      30_000,
      closes,
      { indexKey: "nifty", indexName: "Nifty 50" },
    );
    assert.ok(got, "comparison should be produced");
    assert.strictEqual(got.invested, 24_000);
    assert.strictEqual(Math.round(got.benchmarkValue), 26_400);
    assert.strictEqual(Math.round(got.benchmarkPct), 10);
    assert.strictEqual(Math.round(got.actualPct), 25);
    assert.strictEqual(Math.round(got.spreadPct), 15);
  });

  await check("index line keeps moving through months with no contribution", () => {
    const closes = new Map([
      ["2026-01", 100],
      ["2026-02", 150],
      ["2026-03", 200],
    ]);
    const got = compareToIndex(
      [{ date: new Date("2026-01-10T00:00:00Z"), amount: 10_000 }],
      10_000,
      closes,
      { indexKey: "nifty", indexName: "Nifty 50" },
    );
    assert.ok(got, "comparison should be produced");
    assert.strictEqual(got.series.length, 3, "one point per index month");
    assert.strictEqual(got.series[2].benchmark, 20_000, "100 units x 200");
    assert.strictEqual(got.series[2].invested, 10_000, "invested stays flat");
  });

  await check("bails out rather than skew when a contribution month has no close", () => {
    const closes = new Map([["2026-01", 100]]);
    const got = compareToIndex(
      [
        { date: new Date("2026-01-10T00:00:00Z"), amount: 10_000 },
        { date: new Date("2026-05-10T00:00:00Z"), amount: 10_000 },
      ],
      25_000,
      closes,
      { indexKey: "nifty", indexName: "Nifty 50" },
    );
    assert.strictEqual(got, null, "partial coverage must not produce a figure");
  });

  await check("no index data -> null, never an invented level", () => {
    assert.strictEqual(
      compareToIndex(
        [{ date: new Date("2026-01-10T00:00:00Z"), amount: 1_000 }],
        1_100,
        new Map(),
        { indexKey: "nifty", indexName: "Nifty 50" },
      ),
      null,
    );
  });

  console.log("AA feed currency (guards the rolling window):");
  await check("newest transaction is recent — the feed follows the wall clock", async () => {
    const rows = await getInvestmentTransactions();
    assert.ok(rows.length > 0, "investment feed is empty");
    const newest = rows[0].date; // sorted newest-first
    const ageDays = (Date.now() - newest.getTime()) / 86_400_000;
    // A hardcoded month list going stale is invisible until every surface
    // reads zero, so fail loudly here instead.
    assert.ok(
      ageDays < 40,
      `newest feed transaction is ${Math.round(ageDays)} days old — the AA window has gone stale`,
    );
  });

  await check("the window spans a full year of history, not just recent months", async () => {
    const rows = await getInvestmentTransactions();
    const oldest = rows[rows.length - 1].date;
    const spanMonths =
      (new Date().getFullYear() - oldest.getFullYear()) * 12 +
      (new Date().getMonth() - oldest.getMonth());
    assert.ok(spanMonths >= 11, `feed only spans ${spanMonths} months`);
  });

  await check("a locked ELSS holding stays inside its lock-in as the window rolls", async () => {
    const rows = await getInvestmentTransactions({ search: "ELSS" });
    assert.ok(rows.length > 0, "no ELSS purchase in the feed");
    const bought = rows[0].date;
    const monthsHeld =
      (new Date().getFullYear() - bought.getFullYear()) * 12 +
      (new Date().getMonth() - bought.getMonth());
    assert.ok(
      monthsHeld < 36,
      `ELSS is ${monthsHeld} months old — it has aged out of lock-in, so lockin.ts has nothing to assert`,
    );
  });

  await check("the current month is never wholly empty mid-month", async () => {
    const day = new Date().getDate();
    const rows = await getTransactions("", { month: currentMonth() });
    // Early in a month a real month-to-date feed is legitimately sparse; from
    // the 5th onward there must be something.
    if (day >= 5) {
      assert.ok(rows.length > 0, "current month has no transactions");
    }
  });

  console.log("Net worth reconstruction:");
  await check("series ends exactly at the live reported net worth", async () => {
    const [history, live] = await Promise.all([getNetWorthHistory(), getNetWorth()]);
    assert.strictEqual(history.length, 12, "expected 12 monthly points");
    assert.strictEqual(
      history[history.length - 1].value,
      Math.round(live),
      "chart would disagree with the headline figure",
    );
  });

  await check("every demat purchase is funded by a matching bank debit", async () => {
    // Without the funding leg, net worth grows by the purchase amount out of
    // nowhere — invisible in the spending figures, obvious in the net worth
    // chart. This is the invariant that caught exactly that bug.
    const buys = (await getInvestmentTransactions()).filter(
      (t) => t.type === "DEBIT" && /^(BUY|SIP)\//.test(t.narration),
    );
    assert.ok(buys.length > 0, "no purchases in the feed");

    for (const buy of buys) {
      const month = `${buy.date.getFullYear()}-${String(buy.date.getMonth() + 1).padStart(2, "0")}`;
      const bankRows = await getTransactions("", { month });
      const funded = bankRows.some(
        (r) => r.type === "expense" && Math.round(r.amount) === Math.round(buy.amount),
      );
      assert.ok(
        funded,
        `${buy.narration} (${month}, ₹${buy.amount}) has no matching bank debit`,
      );
    }
  });

  await check("net worth moves by a plausible amount each month", async () => {
    const history = await getNetWorthHistory();
    for (let i = 1; i < history.length; i++) {
      const delta = history[i].value - history[i - 1].value;
      // Monthly income is ₹85k; a jump far above that means money appeared
      // from nowhere rather than being transferred between accounts.
      assert.ok(
        Math.abs(delta) < 150_000,
        `${history[i].month} moved ₹${delta} — check double-entry`,
      );
    }
  });

  console.log(`\n${passed} checks passed.`);
}

main();
