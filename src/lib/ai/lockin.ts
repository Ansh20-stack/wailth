import { getInvestmentTransactions } from "@/lib/financial-data";

/**
 * Deterministic lock-in facts for investment holdings the user might try to
 * sell. The hardest judgment failure observed: on "sell my ELSS", the model
 * intermittently misses that ELSS has a 36-month lock-in and quotes a tax
 * figure on a sale that legally can't happen. Rather than rely on the model
 * chaining get_investment_transactions → search_tax_rules → correct reasoning,
 * we pre-compute the lock-in status here (same pattern as buildRegimeAnalysis)
 * and hand it to the model as a fact in the context pack.
 */

interface LockInRule {
  /** Matches the transaction narration for a BUY of this instrument. */
  test: RegExp;
  label: string;
  lockInMonths: number;
  section: string;
}

const RULES: LockInRule[] = [
  { test: /elss|tax saver|tax-saver/i, label: "ELSS (tax-saver mutual fund)", lockInMonths: 36, section: "Section 80C 3-year lock-in" },
  // Tax-saver bank FDs and NSC are 5-year; PPF is 15-year — extend here as
  // those instruments appear in the transaction feed.
];

export interface LockInStatus {
  label: string;
  section: string;
  lockInMonths: number;
  heldMonths: number;
  unlockDate: Date;
  locked: boolean;
}

/**
 * Lock-in status of a single purchase, or null when no rule matches.
 * Shared by the context-pack facts below and the portfolio UI, so the
 * lock-in periods live in exactly one place.
 */
export function lockInFor(
  narration: string,
  purchaseDate: Date,
  now: Date = new Date(),
): LockInStatus | null {
  const rule = RULES.find((r) => r.test.test(narration));
  if (!rule) return null;

  const heldMonths = monthsBetween(purchaseDate, now);
  return {
    label: rule.label,
    section: rule.section,
    lockInMonths: rule.lockInMonths,
    heldMonths,
    unlockDate: addMonths(purchaseDate, rule.lockInMonths),
    locked: heldMonths < rule.lockInMonths,
  };
}

function monthsBetween(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

function addMonths(d: Date, months: number): Date {
  const r = new Date(d);
  r.setMonth(r.getMonth() + months);
  return r;
}

const SELL_INTENT = /\b(sell|sold|selling|redeem|redeeming|withdraw|withdrawing|exit|cash out|liquidat)\b/i;

/**
 * Build a lock-in fact block for the context pack, or null when the question
 * isn't about selling/withdrawing or the user has no locked holdings.
 */
export async function buildLockInFacts(message: string): Promise<string | null> {
  if (!SELL_INTENT.test(message)) return null;

  // Only surface a holding's lock-in when the question references that
  // instrument — otherwise "sell my TCS shares" would drag in an unrelated
  // ELSS lock-in note and clutter the answer.
  const relevant = RULES.filter((r) => r.test.test(message));
  if (relevant.length === 0) return null;

  let rows;
  try {
    rows = await getInvestmentTransactions({});
  } catch {
    return null;
  }

  const now = new Date();
  const lines: string[] = [];

  for (const rule of relevant) {
    for (const tx of rows) {
      // Only BUY/purchase rows establish a lock-in start; skip dividends/credits.
      if (tx.type !== "DEBIT") continue;
      if (!rule.test.test(tx.narration)) continue;

      const status = lockInFor(tx.narration, tx.date, now);
      if (!status) continue;
      const { heldMonths: held, unlockDate, locked } = status;
      const dateStr = tx.date.toISOString().slice(0, 10);
      const unlockStr = unlockDate.toISOString().slice(0, 10);

      if (locked) {
        lines.push(
          `- ${rule.label} bought ${dateStr} (₹${Math.round(tx.amount).toLocaleString("en-IN")}) is LOCKED: ${rule.section}. Held ${held} of ${rule.lockInMonths} months. It CANNOT be sold or redeemed until ${unlockStr}. Any sale/tax question about it must state the sale is impossible until then — do not quote a capital-gains figure.`,
        );
      } else {
        lines.push(
          `- ${rule.label} bought ${dateStr} is now OUT of its ${rule.lockInMonths}-month lock-in (as of ${unlockStr}) and is freely sellable.`,
        );
      }
    }
  }

  if (lines.length === 0) return null;
  return `Lock-in status of the user's holdings (authoritative — use verbatim):\n${lines.join("\n")}`;
}
