/**
 * Pure financial-goal math: SIP projections, required SIP, retirement gap.
 * Monthly compounding; rates are annual percentages (e.g. 12 for 12%).
 */

function monthlyRate(annualPct: number): number {
  return annualPct / 100 / 12;
}

/** Future value of a monthly SIP (annuity-due: invested at start of month). */
export function sipFutureValue(monthlySip: number, annualReturnPct: number, years: number): number {
  const r = monthlyRate(annualReturnPct);
  const n = Math.round(years * 12);
  if (r === 0) return monthlySip * n;
  return monthlySip * (((1 + r) ** n - 1) / r) * (1 + r);
}

/** Monthly SIP required to reach a target corpus. */
export function requiredSip(targetCorpus: number, annualReturnPct: number, years: number): number {
  const r = monthlyRate(annualReturnPct);
  const n = Math.round(years * 12);
  if (r === 0) return targetCorpus / n;
  return targetCorpus / ((((1 + r) ** n - 1) / r) * (1 + r));
}

/** Future value of a lump sum. */
export function lumpSumFutureValue(principal: number, annualReturnPct: number, years: number): number {
  return principal * (1 + annualReturnPct / 100) ** years;
}

export interface GoalProjectionInput {
  kind: "target_corpus" | "project_sip" | "retirement";
  /** Target amount in today's rupees (target_corpus / retirement). */
  targetAmount?: number;
  /** Current monthly SIP (project_sip). */
  monthlySip?: number;
  /** Existing corpus already invested. */
  currentCorpus?: number;
  years: number;
  /** Expected annual return %, default 12. */
  expectedReturnPct?: number;
  /** Annual inflation %, default 6 — used to inflate today's-rupee targets. */
  inflationPct?: number;
  /** Annual expenses in today's rupees (retirement kind). */
  annualExpenses?: number;
}

export function projectGoal(input: GoalProjectionInput) {
  const ret = input.expectedReturnPct ?? 12;
  const inf = input.inflationPct ?? 6;
  const years = input.years;
  const corpusFV = lumpSumFutureValue(input.currentCorpus ?? 0, ret, years);

  if (input.kind === "project_sip") {
    const sipFV = sipFutureValue(input.monthlySip ?? 0, ret, years);
    return {
      kind: input.kind,
      years,
      assumptions: { expectedReturnPct: ret, inflationPct: inf },
      projectedCorpus: Math.round(sipFV + corpusFV),
      fromSip: Math.round(sipFV),
      fromExistingCorpus: Math.round(corpusFV),
      inTodaysRupees: Math.round((sipFV + corpusFV) / (1 + inf / 100) ** years),
    };
  }

  // Inflate the target (given in today's rupees) to the goal year
  const target =
    input.kind === "retirement"
      ? // 25x inflated annual expenses (4% safe-withdrawal heuristic)
        (input.annualExpenses ?? 0) * (1 + inf / 100) ** years * 25
      : (input.targetAmount ?? 0) * (1 + inf / 100) ** years;

  const gap = Math.max(0, target - corpusFV);
  return {
    kind: input.kind,
    years,
    assumptions: { expectedReturnPct: ret, inflationPct: inf, swpRule: input.kind === "retirement" ? "25x annual expenses (4% rule)" : undefined },
    inflatedTarget: Math.round(target),
    // The number models most often garble by hand: expenses at the goal year.
    ...(input.kind === "retirement" && input.annualExpenses
      ? {
          monthlyExpensesAtRetirement: Math.round(
            ((input.annualExpenses * (1 + inf / 100) ** years) / 12),
          ),
        }
      : {}),
    existingCorpusWillGrowTo: Math.round(corpusFV),
    shortfall: Math.round(gap),
    requiredMonthlySip: Math.round(requiredSip(gap, ret, years)),
    // Deterministic pushback: a ₹0 corpus for a user who HAS a net worth
    // overstates the required SIP — tell the model to re-call correctly.
    ...((input.currentCorpus ?? 0) === 0
      ? {
          warning:
            "currentCorpus was 0. If the user has any net worth or investments, re-call project_goal with currentCorpus set to it — otherwise the shortfall and required SIP are overstated.",
        }
      : {}),
  };
}
