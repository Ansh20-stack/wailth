---
target: transactions/spendings page
total_score: 19
p0_count: 2
p1_count: 2
timestamp: 2026-07-01T16-45-36Z
slug: src-app-dashboard-transactions-page-tsx
---
## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2 | No loading indicators; no signal if month data is live or cached |
| 2 | Match / Real World | 3 | "Spendings" is non-standard English; emoji icons are inconsistent |
| 3 | User Control & Freedom | 2 | "See all" buttons go nowhere; no undo or transaction correction path |
| 4 | Consistency & Standards | 2 | Identical CardLabel on all 7 section headers flattens hierarchy |
| 5 | Error Prevention | 1 | No budget overrun state; no empty-state design; broken "See all" affordance |
| 6 | Recognition Rather Than Recall | 3 | Transaction rows are scannable; budget card gives context in place |
| 7 | Flexibility & Efficiency | 1 | No filtering, sorting, keyboard shortcuts, or power-user paths anywhere |
| 8 | Aesthetic & Minimalist | 2 | CardLabel repetition and emoji noise; card bg vs page bg contrast is ~3% luminance |
| 9 | Error Recovery | 1 | No error states designed; broken actions have no recovery; chart fail is silent |
| 10 | Help & Documentation | 2 | Ask WAILTH AI is the sole help surface; no tooltips, no inline hints |
| Total | | 19/40 | Acceptable — significant improvements needed |

## Anti-Patterns Verdict

LLM: Fails AI slop test. CardLabel eyebrow on all 7 sections (strongest tell), hero-metric template, identical two-panel card grid, emoji as icon shorthand.
Detector: 0 findings — code passes static analysis. Issues are structural/compositional.

## Overall Impression

Strong structural bones undermined by CardLabel applied uniformly and a hero number with no emotional frame. The paycheck chip is the standout component. Biggest opportunity: hierarchy differentiation and contextual framing of the primary metric.

## Priority Issues

P0 — CardLabel monoculture kills hierarchy (7 instances, identical visual weight)
P0 — Contrast failure: muted-foreground oklch(0.556) ≈ 3.5:1 on white (fails WCAG AA)
P1 — Hero number has no emotional frame (no delta, no budget bar, no color state)
P1 — "See all" buttons are broken affordances (button elements that don't navigate)
P2 — Transaction amounts carry no income/expense signal (no color, no sign prefix)

## Persona Red Flags

Alex: No filtering/sorting/search; passive For You strip; no keyboard shortcuts; no multi-month view.
Sam: 7 CardLabel instances fail contrast; emoji icons lack aria-label; chart likely inaccessible; color-only budget status.
Priya: "Spendings" grammar error in H1; no salary-to-spend narrative; AI surface is passive; recurring categories need Indian financial instrument literacy.
