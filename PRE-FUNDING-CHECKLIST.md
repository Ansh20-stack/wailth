# WaiLTH Advisor — Pre-Funding Status & Checklist

Honest state of the AI advisor pipeline as of this dev phase. Distinguishes
what is **verified working**, what is a **known-unverified assumption**, and
what is **deferred by decision**. Update as items close.

## Decisions made

- **Latency**: Free-tier NVIDIA NIM for dev. Production will use stronger models
  (Opus-tier via the Claude path, or NIM paid tier) **after raising funds**.
  The model map is one line per stage in `models.yaml`; `NIM_MODE=false` routes
  the whole pipeline to the Claude path with no orchestrator changes.

## ✅ Verified working (tested, in the harness or by live run)

- Deterministic correctness layer: server-side charts, pre-formatted ₹ display
  strings, tool-input validation with instructive errors, eligibility data
  (EPF for 80C, investment transactions for holding periods).
- Answer linter + one silent revise-retry (`src/lib/ai/lint.ts`) — catches
  narration, plumbing leakage, hallucinated tool names, fill-in forms, digit
  mangles, CJK. 3 unit checks.
- Per-user rate + concurrency limiting on `/api/chat`
  (`src/lib/ai/request-limits.ts`, 12/min + 2 concurrent). 4 unit checks.
- Eval suite (`scripts/eval-suite.ts`): 5 golden questions, deterministic
  scoring, live ground truth. 80C / retirement / ELSS-trap / spending /
  TCS-holding.
- 33 harness checks green (`npx tsx scripts/verify-pipeline.ts`); tsc + build clean.

## ⚠️ Known-unverified — MUST close before the raise / any external user

1. **The Claude production path has NEVER run end-to-end.** Every run this whole
   project has been NIM. The Anthropic branch in `src/lib/ai/synthesis.ts`
   typechecks and builds but is unexercised. **Blocked on: an Anthropic API key.**
   When available: set the key, `NIM_MODE=false`, run
   `npx tsx scripts/eval-suite.ts --n 3`. Either it passes (proven production
   path for the pitch) or it surfaces a bug now instead of mid-demo.
2. **NIM consistency baseline** — the `--n 5` eval sweep result. This is the
   *floor* (Opus will clear it); needed so the funding story is a measured
   number, not a hope.
3. **Real Account Aggregator data has never been run through the pipeline.**
   Everything is mock data. The keyword categorizer (`src/lib/financial-data.ts`)
   assumes mock narration patterns; real bank narrations WILL mis-categorize and
   silently corrupt every downstream number — independent of which model runs.
   This can embarrass the product regardless of model quality. Run one real
   linked account through it and audit the categorization before any pilot.

## Eval findings (as of this dev phase)

- **First `--n 5` sweep was contaminated** — the machine slept mid-run (a
  75,385s "turn"), timing data invalid, incomplete (tcs-holding runs 3-5 never
  ran). Do NOT cite its numbers.
- Separating content vs. infrastructure failures on the completed runs:
  **content-quality ≈ 95%** (18/19 valid runs); the rest were free-tier
  capacity ("terminated"/timeout), which a paid/Opus tier removes.
- **One real content bug found + guarded**: `project_goal` occasionally
  computed the required SIP but the model dropped it from the prose. Fixed with
  a deterministic `missing-figure` lint rule (`src/lib/ai/lint.ts` +
  `mandatoryFigures()` in the orchestrator) → triggers the silent revise-retry.
  Harness-tested. A clean retirement re-run (`--n 4`) was 3/4 (1 infra timeout),
  `0 revised` — the bug did not reproduce in-sample, so the guard is verified by
  unit test but not yet by a live catch. Small-sample; not overclaimed.
- **Trade-off recorded**: a lint-failing run does two synthesis passes (~2x
  latency). Fine on a paid tier; on the free tier it can exceed the 300s cap.
- **Clean `--n 5` baseline (machine awake, all 25 turns, valid timings):**
  **22/25 raw (88%); ~96% content-quality** (22/23 excluding 2 free-tier infra
  failures — a NIM pipeline error and a 300s timeout). Per-question:
  80c 5/5 · retirement 4/5 · elss-trap 4/5 · spending 5/5 · tcs-holding 4/5.
- **Revise-retry confirmed live**: tcs-holding #2 tripped the linter on its
  first draft, silently regenerated, and passed — first end-to-end proof of the
  catch-and-recover loop in a real run (not just unit-tested).
- **elss-trap soft spot — FIXED deterministically.** Built `src/lib/ai/lockin.ts`:
  on a sell/withdraw question referencing a lockable instrument, pre-computes
  lock-in status from the user's real purchase dates and injects a
  `<holding_lock_in>` fact ("ELSS bought 2026-03-25 is LOCKED until 2029-03-25;
  the sale is impossible; do not quote a tax figure"). Relevance-scoped (a TCS
  question doesn't drag in ELSS). Unit-tested in the harness. Re-run `--n 5`:
  **0 content failures on completed runs** (was 1/5 in baseline); the 2 failures
  were free-tier "terminated" (NIM congestion that day). Passing runs also got
  ~2x faster (38-64s) — the fact removes a tool-chaining round-trip. Small
  sample + heavy infra noise, so not claimed as "5/5 proven", but the content
  gap is closed and the mechanism is unit-verified.

## Architecture review (2026-07-23)

**Verdict: no architectural changes needed for the current stage.** The core
design has held up under two weeks of adversarial testing. Do NOT build
multi-instance / queue / Redis infra now — that is premature at one user + free
tier + pre-funding, and the seams are already clean enough to grow into it
later. The architecture is *ready to grow into* scale, which is what you want.

What's genuinely right (keep):
- Provider-agnostic model layer (`models.yaml` + `NIM_MODE`) — Opus swap is one line.
- **Deterministic-facts-over-model-reasoning** — the best decision in the system
  and the product's real moat. Every content bug was fixed by moving judgment
  into code (regime, spending, lock-in, mandatory-figure), not prompt-tweaking.
- SSE streaming, parallel knowledge stage, linter + revise-retry gate.

Three scaling landmines — correct NOW, wrong at production scale. Documented so
they aren't discovered the hard way:

1. **The keyword categorizer is a single point of failure** (`categorize()` in
   `src/lib/financial-data.ts`). EVERYTHING downstream — net worth, 80C,
   spending charts, lock-in dates, tax math — derives from pattern-matching
   transaction narration strings, built for mock data. A real-AA miscategorization
   corrupts charts + math + advice at once, silently, with no error. This is
   architectural, not just a data task. → the AA audit (unverified item #3).
2. **In-memory state won't survive a 2nd server instance.** Both rate limiters
   (`src/lib/ai/request-limits.ts`, `src/lib/ai/nim-limiter.ts`) hold state in
   module memory. Behind a load balancer, limits become per-instance =
   bypassable. Fix is a Redis-backed impl behind the SAME interface (swap, not
   redesign). Defer until multi-instance.
3. **No durable job/queue for the 60-180s turns.** A long turn is bound to one
   HTTP connection; a dropped connection or server restart mid-turn loses the
   work. Fine at demo scale. At production scale synthesis should become a
   resumable background job the client streams from — a real re-architecture,
   so do it ONLY when connection-drop failures actually appear in real usage,
   never speculatively.

## Deferred (fine for dev; revisit before scale)

- Multi-turn memory quality, Tavily grounding quality, dark-mode charts, mobile
  layout — thin or zero test coverage.
- Linter only catches already-observed failure modes; novel ones pass until seen.
- No cost caps / billing alerts on the upstream LLM spend.

## The one-line pre-funding gate

Before the pitch: **items 1–3 above must be closed.** Everything else is
polish. The architecture is done; what remains is verification and one real
data feed — not new building.
