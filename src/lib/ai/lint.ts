/**
 * Deterministic answer linter — the last gate before an answer reaches the
 * user. Prompt rules are probabilistic (open-weight models obey them
 * ~60-80% per run); these checks catch the observed failure modes and let
 * the orchestrator silently regenerate instead of shipping a bad run.
 *
 * Every check here corresponds to a failure actually seen in this product:
 * process narration, tool/plumbing leakage, hallucinated tool mentions,
 * fill-in-the-blanks forms, digit-grouping magnitude mangles, CJK slips.
 */

export interface LintFinding {
  rule: string;
  detail: string;
}

const TOOL_NAMES = new Set([
  "get_net_worth",
  "get_accounts",
  "get_transaction_summary",
  "get_spending_by_category",
  "get_transactions",
  "get_investment_transactions",
  "get_monthly_history",
  "get_market_brief",
  "calc_80c_utilization",
  "compare_tax_regimes",
  "calc_capital_gains_tax",
  "project_goal",
  "search_tax_rules",
]);

// "let me know" is a legitimate closing — exclude it from the narration check.
const NARRATION = /\b(let me(?! know)|now i'?ll|first,? i'?ll|i'?ll now|one moment|i'?m (checking|pulling|gathering)|pulling (everything|it all) together|here'?s the revised|time to (run|fetch|pull))\b/i;

const PLUMBING = /\b(tool (call|error|failure|resolution|output|response)s? (failed|error|unavailable|inaccessible)?|technical issue with (my|the)|ERROR IN [A-Z]|await(ing)? tool|once the .{0,40} tool is (accessible|available|resolved)|as previously charted)\b/i;

const FORM_PATTERNS = /(₹\s*_{2,}|_{4,}|\bXXXX+\b|response format for (your|the) reply|please respond with the following|awaiting details for)/i;

const CJK = /[一-鿿぀-ヿ]/;

/** Extract ₹ amounts from answer text as plain digit strings. */
function extractAmounts(text: string): string[] {
  const out: string[] = [];
  const re = /₹\s*([\d,]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const digits = m[1].replace(/,/g, "");
    if (digits.length >= 4) out.push(digits); // ignore tiny amounts
  }
  return out;
}

/**
 * Extract legitimate numbers from the haystack (tool-result JSON + context
 * pack). Tool JSON carries raw numbers with no ₹ prefix ("totalIncome":88600),
 * so match bare numeric tokens as well as ₹ amounts.
 */
function extractHaystackNumbers(haystack: string): Set<string> {
  const out = new Set<string>();
  const re = /\d[\d,]{3,}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(haystack)) !== null) {
    const digits = m[0].replace(/,/g, "");
    if (digits.length >= 4) out.add(digits);
  }
  return out;
}

/**
 * Digit-grouping mangle detector. A mangle preserves the leading digits and
 * appends zeros (88600 → 8860000, i.e. ₹88,600 → ₹88,60,000). Flag a text
 * amount when a haystack amount is a strict prefix of it, the remainder is
 * all zeros, and the ratio is 10/100/1000 — the exact signature observed.
 */
function findMangles(textAmounts: string[], haystackAmounts: Set<string>): string[] {
  const mangled: string[] = [];
  for (const t of textAmounts) {
    if (haystackAmounts.has(t)) continue; // exact match — fine
    for (const h of haystackAmounts) {
      if (
        t.length > h.length &&
        t.length - h.length <= 3 &&
        t.startsWith(h) &&
        /^0+$/.test(t.slice(h.length))
      ) {
        mangled.push(`₹${t} looks like a x${10 ** (t.length - h.length)} mangle of ₹${h}`);
        break;
      }
    }
  }
  return mangled;
}

export interface MandatoryFigure {
  /** Human label for the finding message, e.g. "required monthly SIP". */
  label: string;
  /** The raw number that MUST appear in the answer text. */
  value: number;
}

export interface LintInput {
  text: string;
  /** JSON strings of successful tool results + the context pack — the set of "legitimate" numbers. */
  haystack: string;
  /**
   * Headline figures a successful tool produced that the answer is REQUIRED to
   * surface (e.g. the required SIP from project_goal). A tool that computed the
   * answer's core number, then dropped it from the prose, is a real failure the
   * digit checks above can't see.
   */
  mustInclude?: MandatoryFigure[];
}

/** Digits of a number as it could appear grouped or plain in text. */
function numberVariants(n: number): string[] {
  const plain = String(Math.round(n));
  const grouped = Math.round(n).toLocaleString("en-IN");
  return [plain, grouped.replace(/,/g, ""), grouped];
}

export function lintAnswer({ text, haystack, mustInclude }: LintInput): LintFinding[] {
  const findings: LintFinding[] = [];

  if (mustInclude) {
    const textDigits = text.replace(/,/g, "");
    for (const fig of mustInclude) {
      const variants = numberVariants(fig.value);
      const present = variants.some((v) => textDigits.includes(v.replace(/,/g, "")));
      if (!present) {
        findings.push({
          rule: "missing-figure",
          detail: `${fig.label} (₹${fig.value.toLocaleString("en-IN")}) was computed but is absent from the answer`,
        });
      }
    }
  }

  const narration = text.match(NARRATION);
  if (narration) findings.push({ rule: "narration", detail: `process narration: "${narration[0]}"` });

  const plumbing = text.match(PLUMBING);
  if (plumbing) findings.push({ rule: "plumbing", detail: `tool/plumbing leakage: "${plumbing[0]}"` });

  // Any snake_case()-style call mention, or a registry tool name in prose.
  const callMention = text.match(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\s*\(\)/);
  if (callMention) {
    findings.push({ rule: "tool-mention", detail: `tool-call syntax in prose: "${callMention[0]}"` });
  } else {
    for (const name of TOOL_NAMES) {
      if (text.includes(name)) {
        findings.push({ rule: "tool-mention", detail: `tool name in prose: "${name}"` });
        break;
      }
    }
  }

  const form = text.match(FORM_PATTERNS);
  if (form) findings.push({ rule: "form", detail: `fill-in form pattern: "${form[0]}"` });

  if (CJK.test(text)) findings.push({ rule: "language", detail: "non-English (CJK) characters in answer" });

  const mangles = findMangles(extractAmounts(text), extractHaystackNumbers(haystack));
  for (const m of mangles.slice(0, 3)) findings.push({ rule: "number-mangle", detail: m });

  return findings;
}

/** Feedback block appended to the context pack for the regeneration attempt. */
export function lintFeedback(findings: LintFinding[]): string {
  return (
    `<quality_feedback>\nYour previous draft was REJECTED by an automated quality check. Problems found:\n` +
    findings.map((f) => `- [${f.rule}] ${f.detail}`).join("\n") +
    `\nRewrite the answer completely, fixing every problem above. Do not mention this feedback or that a previous draft existed.\n</quality_feedback>`
  );
}
