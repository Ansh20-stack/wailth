# WaiLTH AI Advisor — Architecture

How the multi-agent financial advisor fits together. Companion to
`PRE-FUNDING-CHECKLIST.md` (which tracks verified/unverified/deferred state).

## Guiding principle

**Deterministic facts over model reasoning.** Anything correctness-critical —
every rupee figure, every chart, every eligibility verdict — is computed in
code and handed to the model as a *fact*, never left for the model to reason
out. The LLM writes narration and judgment on top of facts it cannot get wrong.
This is why the product stays reliable on a weak free-tier model: a flaky model
can't render a wrong chart or misgroup a number, because it never produced them.

Every content bug found in testing was fixed by moving the failing judgment
into code (regime analysis, spending breakdown, lock-in status, mandatory
headline figures) — not by tweaking a prompt.

## Provider strategy

Provider-agnostic by design. `models.yaml` maps every stage to a model; the
`NIM_MODE` env flag selects the profile:

- `NIM_MODE=true` → the whole pipeline runs on NVIDIA NIM's OpenAI-compatible
  endpoint (free tier, dev). One shared API key, rate-limited.
- `NIM_MODE` unset → the "default" profile (Claude for synthesis, Gemini
  router, OpenAI embeddings/context, Perplexity grounding).

Swapping to production models is a one-line edit per stage in `models.yaml`;
no orchestrator code changes. `src/lib/ai/config.ts` resolves the active
profile (env override → yaml → hardcoded fallback).

## Request lifecycle

```
POST /api/chat  (src/app/api/chat/route.ts)
  → auth gate (401) + synthesisReady gate (503) + per-user rate limit (429)
  → load/create Conversation (ownership-checked), persist the user message
  → ReadableStream: drive runPipeline(), forward each yield as an SSE event
  → on done: persist assistant Message (+ toolCalls + viz), fire after() work
     (memory extraction, trace flush)

runPipeline()  (src/lib/ai/orchestrator.ts) — the "semantic kernel"
  1. ROUTER          route the question to an agent (router.ts)
     NIM: llama-3.3-70b → keyword heuristic
     default: Gemini → Haiku → keyword heuristic
  2. PARALLEL KNOWLEDGE STAGE (Promise.allSettled — route-independent work
     starts before the router even returns):
       - grounding      Tavily (NIM) / Perplexity (default), if web-relevant
       - RAG            pgvector cosine search over the tax corpus
       - memory         per-user durable facts from past sessions
       - snapshot       net worth + this month's income/expenses
       - regime analysis   (investment agent) pre-computed old-vs-new verdict
       - spending prefetch (spending questions) real category data + chart
       - lock-in facts     (sell questions) pre-computed lock-in status
  3. CONTEXT         compress history + assemble the context pack (context.ts).
     The pack rides in the FIRST USER TURN, never the system prompt, so the
     system prompt stays byte-stable for prompt caching.
  4. SYNTHESIS       the routed agent's streaming tool-use loop (synthesis.ts)
  5. LINT GATE       lintAnswer() on the draft; on failure, ONE silent
     revise-retry with the findings as feedback (a "revise" SSE event tells
     the client to discard the rejected draft).
```

## The four agents

`src/lib/ai/agents.ts` — Forecasting, Investment, Spending, General. They are
**not** separate services or models: each is a `{systemPrompt, toolSubset}`
configuration of the one synthesis loop. The router picks which config to load.
A shared base prompt carries the WaiLTH persona, Indian-finance domain rules,
communication discipline (no narration, no plumbing leakage, copy Display
strings verbatim), and the eligibility-first / regime-first rules.

## Synthesis (`src/lib/ai/synthesis.ts`)

Two implementations behind one `runSynthesis()` signature:
- **Anthropic path** — native tool-use, adaptive thinking, prompt caching.
- **NIM path** — OpenAI-compatible function calling. Extra guardrails the
  open-weight models need: buffered narration dropped pre-tool, live-streamed
  post-tool; malformed tool-arg sanitization; empty-completion retry; a
  capacity fallback chain across models when a NIM worker pool exhausts;
  parallel tool calls for DeepSeek, serialized for Nemotron (it corrupts
  parallel arg streams). Both paths collect `toolOutputs` for the linter and
  build charts from successful tool results.

## Tools (`src/lib/ai/tools/`)

13 native tools over the existing data layer — no MCP servers. `definitions.ts`
holds the JSON schemas (single source of truth), `handlers.ts` executes them
(zod-validated inputs, `userId` threaded server-side, pre-formatted `*Display`
rupee strings in every result), `index.ts` maps agents → tool subsets. Tax
calculators (`tax.ts`) and goal math (`goals.ts`) are pure functions.

## Deterministic pre-computations (the moat)

Computed in the orchestrator, injected into the context pack as authoritative
facts the model must lead with / obey:
- **Regime analysis** — old-vs-new tax verdict from real income.
- **Spending breakdown** — real category data + the guaranteed allocation chart.
- **Lock-in facts** (`lockin.ts`) — "ELSS bought X is LOCKED until Y; the sale
  is impossible; do not quote a tax figure."
- **Mandatory figures** — headline numbers a tool computed (e.g. required SIP)
  that the answer is REQUIRED to surface, enforced by the linter.

## Answer linter (`src/lib/ai/lint.ts`)

The last gate before an answer ships. Deterministic checks, each mapping to an
observed failure: process narration, tool/plumbing leakage, hallucinated tool
names, fill-in-the-blank forms, non-English characters, digit-grouping mangles
(₹88,600 → ₹88,60,000, detected against the tool outputs), and missing
mandatory figures. A failing draft triggers one silent regeneration.

## Charts (`src/lib/ai/viz.ts` + `components/advisor/viz-card.tsx`)

Built server-side from tool results (`buildViz`), streamed as `viz` SSE events,
persisted on `Message.viz`. Five kinds: allocation bar, income/expense bars,
net-worth trend (Recharts), 80C gauge, regime comparison. Colors are validated
per the dataviz method; the net-worth trend uses the brand `--primary`.

## Portfolio surface (`/portfolio`)

Three deterministic modules behind one page, all reading the same AA feed:

- **`src/lib/portfolio.ts`** parses purchase narrations into holdings, lots,
  sleeves and allocation. It quotes a return for ONE sleeve only — the demat
  account, whose entire cost basis falls inside the AA window. EPF and the FD
  carry opening balances that predate the window, so their return is absent
  rather than approximated. Per-holding P&L does not exist here at all: the feed
  has no historical prices, so it cannot be derived.
- **`src/lib/benchmark.ts`** compares the portfolio to an index by replaying the
  user's OWN contribution schedule into it — each rupee buying index units on
  the date it was actually invested. A lump-sum comparison would overstate the
  index against a staged SIP; four harness checks pin this, including the
  lump-sum trap and the bail-out when a contribution month has no close.
- **`src/lib/quotes.ts`** resolves each holding to a market symbol (NSE tickers
  for equities, direct-growth Morningstar tickers for the funds) for live price,
  52-week range and volume. Market cap, P/E and company profiles are absent:
  Yahoo's fundamentals endpoint refuses unauthenticated requests, and nothing
  fabricates them.

Prices are never combined with cost basis into a profit figure, because the
sample purchase prices would not reconcile against today's market.

## Dashboard figures — all derived

Nothing on the dashboard is a literal any more:

- **Net worth history** (`getNetWorthHistory`) walks each account's reported
  balance backwards through its own monthly flows. The sign convention differs
  by account type and matters: on a bank or card a DEBIT is money out, but on a
  demat, PF or deposit account the feed reports movements INTO the holding.
  Market appreciation is not a transaction, so historical points value that
  sleeve at cost basis; the newest point is always the live total, so the chart
  and the headline cannot disagree.
- **Spending baseline** (`getSpendingBaseline`) is the median of the trailing
  three complete months, replacing a hardcoded ₹60,000 duplicated across two
  pages.
- **Recurrence** (`getRecurringMerchants`) requires a merchant in ≥3 distinct
  months with recent activity, and separates fixed bills from variable recurring
  spend by coefficient of variation — so rent and subscriptions get a predicted
  due date and food delivery does not.
- **Credit utilisation** (`getCreditUtilisation`) uses the real card balance
  against a sanctioned limit. It replaced a fabricated bureau score; Indian
  bureau access needs a commercial agreement, so a real score is unavailable.
- **Weekly buckets** (`getWeeklyHistory`) bucket real transactions by calendar
  week, replacing a divide-by-four.
- **Market Watch** plots real index closes from the same Yahoo endpoint
  `market.ts` already used.

## The AA window is rolling

`src/lib/aa/providers/mock.ts` derives its 13-month window from the current
date. It was a hardcoded list of literals, which meant every month-keyed
surface would empty the moment the clock passed the last entry. Seasonal events
key off calendar month; structural ones (equity buys, the ELSS lumpsum) key off
window offset so holding periods and the ELSS lock-in stay stable. Each equity
purchase emits two rows — a bank debit and the demat position — because emitting
only the latter made net worth grow out of nowhere.

## Deploy notes

Advisor turns run 60-180s, and a draft that trips the linter does two synthesis
passes. `maxDuration = 300` on `/api/chat` reflects that. **Vercel Hobby clamps
functions to 60s and would truncate answers mid-stream**; Pro allows 300s. A
long-lived Node host has no such cap and suits SSE better. Pin to a single
instance either way — both rate limiters hold state in module memory, so
multiple instances make the shared-key NIM limiter bypassable.

## RAG (`src/lib/ai/rag/`)

pgvector over a small Indian-tax corpus (`prisma/rag-corpus/`). The `embedding`
column is dimensionless with an `embeddingModel` tag, so OpenAI (1536d) and NIM
nv-embed (4096d) corpora coexist; retrieval filters by the active model so
dimensions never mix. Seed with `npm run seed:rag`.

## Rate limiting

- `request-limits.ts` — per-user turn cap (12/min) + concurrency cap (2),
  keyed on the authenticated user id. In-memory (single-instance).
- `nim-limiter.ts` — shared sliding-window limiter for the NIM key (~40 RPM),
  with 429/503 retry and honoring Retry-After.

## Persistence (Prisma)

`Conversation`, `Message` (`toolCalls`, `viz` JSON), `UserMemory`,
`RegulatoryChunk` (pgvector), `PipelineTrace` (per-stage provider/latency/tokens
for observability).

## Verification

- `scripts/verify-pipeline.ts` — 46 deterministic unit checks (tax math, tools,
  viz building, linter, lock-in, rate limits, index benchmarking, AA-window
  currency, net-worth reconstruction and its double-entry invariant).
  Run: `npx tsx scripts/verify-pipeline.ts`.
- `scripts/eval-suite.ts` — 5 golden questions × N runs against the LIVE
  pipeline, auto-scored with live ground truth. Run: `npx tsx scripts/eval-suite.ts --n 5`.

## Known scaling landmines (see PRE-FUNDING-CHECKLIST.md)

1. The keyword categorizer (`financial-data.ts` `categorize()`) is a single
   point of failure — feeds every number, built for mock data, untested on real
   AA narrations. This is now the ONLY remaining fabrication risk on the
   dashboard: every figure is derived, but all of them derive from this
   pattern-matching step.
2. In-memory rate-limit state won't survive multi-instance (needs Redis behind
   the same interface).
3. Long turns are bound to one HTTP connection (needs a resumable job at scale).
