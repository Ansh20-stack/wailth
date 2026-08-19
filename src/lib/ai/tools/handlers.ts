import { z } from "zod";
import {
  currentMonth,
  getAccountSummaries,
  getEpfContributions,
  getInvestmentTransactions,
  getMonthlyHistory,
  getNetWorth,
  getNetWorthHistory,
  getSpendingByCategory,
  getTransactionSummary,
  getTransactions,
} from "@/lib/financial-data";
import { getMarketBrief } from "@/lib/market";
import { searchRegulatoryCorpus } from "../rag/retrieval";
import { calcCapitalGainsTax, compareTaxRegimes, LIMIT_80C } from "./tax";
import { projectGoal } from "./goals";

const MonthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/)
  .optional();

/**
 * Pre-formatted ₹ strings shipped alongside raw numbers. Open-weight models
 * frequently mangle Indian digit grouping when re-formatting raw numbers
 * (88600 → "₹88,60,000") — giving them a *Display field to copy verbatim
 * removes that failure mode. Raw numeric fields stay for the viz builders.
 */
function inrDisplay(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

const schemas = {
  get_net_worth: z.object({}),
  get_accounts: z.object({}),
  get_transaction_summary: z.object({ month: MonthSchema }),
  get_spending_by_category: z.object({ month: MonthSchema }),
  get_transactions: z.object({
    month: MonthSchema,
    category: z.string().optional(),
    search: z.string().optional(),
  }),
  get_monthly_history: z.object({ months: z.number().int().min(1).max(12).optional() }),
  get_market_brief: z.object({}),
  calc_80c_utilization: z.object({}),
  compare_tax_regimes: z.object({
    grossIncome: z.number().positive(),
    deduction80C: z.number().nonnegative().optional(),
    deduction80D: z.number().nonnegative().optional(),
    otherDeductions: z.number().nonnegative().optional(),
    isSalaried: z.boolean().optional(),
  }),
  calc_capital_gains_tax: z
    .object({
      assetType: z.enum(["equity", "debt_mf", "property_or_gold"]),
      gain: z.number(),
      holdingMonths: z.number().int().nonnegative(),
    })
    // Reject placeholder calls (gain=0/holdingMonths=0) — models make them
    // "to show the format", then present the meaningless ₹0 result.
    .superRefine((v, ctx) => {
      if (v.gain === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "gain must be the actual capital gain in ₹ — derive it from the user's transactions/holdings (get_transactions, get_accounts) or their stated figure; do not call with a 0 placeholder",
        });
      }
      if (v.holdingMonths === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "holdingMonths must be the real holding period — compute it from the purchase date in the user's transactions. Reminder: ELSS/tax-saver funds cannot be redeemed at all before 36 months (lock-in)",
        });
      }
    }),
  project_goal: z
    .object({
      kind: z.enum(["target_corpus", "project_sip", "retirement"]),
      targetAmount: z.number().positive().optional(),
      monthlySip: z.number().nonnegative().optional(),
      currentCorpus: z.number().nonnegative().optional(),
      years: z.number().positive(),
      expectedReturnPct: z.number().positive().optional(),
      inflationPct: z.number().nonnegative().optional(),
      annualExpenses: z.number().positive().optional(),
    })
    // Each kind has one field that makes the math meaningful; without it the
    // calculators would silently produce ₹0 targets. Reject with a message
    // that tells the model exactly which parameter to add.
    .superRefine((v, ctx) => {
      if (v.kind === "retirement" && v.annualExpenses == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'kind "retirement" requires annualExpenses (current annual living expenses in ₹, e.g. monthly expenses × 12)',
        });
      }
      if (v.kind === "target_corpus" && v.targetAmount == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'kind "target_corpus" requires targetAmount (the goal amount in today\'s ₹)',
        });
      }
      if (v.kind === "project_sip" && v.monthlySip == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'kind "project_sip" requires monthlySip (the monthly SIP amount in ₹)',
        });
      }
    }),
  get_investment_transactions: z.object({ search: z.string().optional() }),
  search_tax_rules: z.object({ query: z.string().min(2) }),
} as const;

/** Months of the current Indian financial year (April → now). */
function fyMonthsToDate(): string[] {
  const now = new Date();
  const fyStartYear = now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
  const months: string[] = [];
  const cursor = new Date(fyStartYear, 3, 1); // April
  while (cursor <= now) {
    months.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`);
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return months;
}

const ELIGIBLE_80C = /elss|tax saver|ppf|epf|lic|nps|sukanya|life insurance|home loan principal|tuition/i;

async function calc80cUtilization(userId: string) {
  const months = fyMonthsToDate();
  const [rowsByMonth, epfContributions] = await Promise.all([
    Promise.all(months.map((m) => getTransactions(userId, { month: m }))),
    // EPF lives in an investment-side account excluded from spending analysis —
    // it must be sourced separately or 80C silently undercounts.
    getEpfContributions(months),
  ]);

  const contributions: { month: string; merchant: string; amount: number }[] = [];
  for (let i = 0; i < months.length; i++) {
    for (const r of rowsByMonth[i]) {
      const isEligible =
        (r.category === "Savings transfer" || r.category === "Financial") &&
        ELIGIBLE_80C.test(r.merchant);
      if (isEligible && r.type === "expense") {
        contributions.push({ month: months[i], merchant: r.merchant, amount: r.amount });
      }
    }
  }
  for (const epf of epfContributions) {
    contributions.push({
      month: epf.month,
      merchant: "EPF Contribution (employee share)",
      amount: epf.employeeShare,
    });
  }
  contributions.sort((a, b) => a.month.localeCompare(b.month));

  const used = Math.min(
    contributions.reduce((s, c) => s + c.amount, 0),
    LIMIT_80C * 2, // sanity cap for reporting; actual deduction caps at LIMIT_80C
  );
  return {
    financialYearMonths: `${months[0]} to ${months[months.length - 1]}`,
    limit: LIMIT_80C,
    eligibleContributions: contributions,
    totalContributed: Math.round(used),
    deductionUsable: Math.min(Math.round(used), LIMIT_80C),
    remainingHeadroom: Math.max(0, LIMIT_80C - Math.round(used)),
    note: "Detected from transaction history (ELSS/PPF/LIC etc.) plus EPF account contributions. EPF employee share is estimated as 50% of the combined EMP+EMPLOYER credit; only the employee's own contribution counts toward 80C. NPS 80CCD(1B) gives an extra ₹50k outside this limit.",
  };
}

/**
 * Execute a tool by name. `userId` always comes from the server session,
 * never from the model. Returns a JSON-serializable result or throws.
 *
 * Zod validation failures are rewritten into terse one-line messages — models
 * recover far better from "years: Required" than from a raw ZodError JSON dump.
 */
export async function executeTool(name: string, rawInput: unknown, userId: string): Promise<unknown> {
  try {
    return await executeToolInner(name, rawInput, userId);
  } catch (err) {
    if (err instanceof z.ZodError) {
      const issues = err.issues
        .map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message))
        .join("; ");
      throw new Error(`Invalid arguments for ${name} — ${issues}`);
    }
    throw err;
  }
}

async function executeToolInner(name: string, rawInput: unknown, userId: string): Promise<unknown> {
  switch (name) {
    case "get_net_worth": {
      schemas.get_net_worth.parse(rawInput ?? {});
      const [netWorth, history] = await Promise.all([getNetWorth(), getNetWorthHistory()]);
      return {
        netWorth: Math.round(netWorth),
        netWorthDisplay: inrDisplay(netWorth),
        history: history.map((h) => ({ ...h, display: inrDisplay(h.value) })),
      };
    }
    case "get_accounts": {
      schemas.get_accounts.parse(rawInput ?? {});
      return await getAccountSummaries();
    }
    case "get_transaction_summary": {
      const { month } = schemas.get_transaction_summary.parse(rawInput ?? {});
      const m = month ?? currentMonth();
      const s = await getTransactionSummary(userId, m);
      return {
        month: m,
        ...s,
        totalIncomeDisplay: inrDisplay(s.totalIncome),
        totalExpensesDisplay: inrDisplay(s.totalExpenses),
        netDisplay: inrDisplay(s.net),
      };
    }
    case "get_spending_by_category": {
      const { month } = schemas.get_spending_by_category.parse(rawInput ?? {});
      const m = month ?? currentMonth();
      const categories = await getSpendingByCategory(userId, m);
      return {
        month: m,
        categories: categories.map((c) => ({ ...c, totalDisplay: inrDisplay(c.total) })),
      };
    }
    case "get_transactions": {
      const input = schemas.get_transactions.parse(rawInput ?? {});
      const rows = await getTransactions(userId, {
        month: input.month,
        category: input.category,
        search: input.search,
      });
      return rows.slice(0, 50).map((r) => ({
        date: r.date.toISOString().slice(0, 10),
        merchant: r.merchant,
        category: r.category,
        type: r.type,
        amount: r.amount,
        account: r.account?.name ?? null,
      }));
    }
    case "get_monthly_history": {
      const { months } = schemas.get_monthly_history.parse(rawInput ?? {});
      const rows = await getMonthlyHistory(months ?? 6);
      return rows.map((r) => ({
        ...r,
        incomeDisplay: inrDisplay(r.income),
        expensesDisplay: inrDisplay(r.expenses),
      }));
    }
    case "get_market_brief": {
      schemas.get_market_brief.parse(rawInput ?? {});
      return await getMarketBrief();
    }
    case "calc_80c_utilization": {
      schemas.calc_80c_utilization.parse(rawInput ?? {});
      return await calc80cUtilization(userId);
    }
    case "compare_tax_regimes": {
      const r = compareTaxRegimes(schemas.compare_tax_regimes.parse(rawInput));
      return {
        ...r,
        oldTotalTaxDisplay: inrDisplay(r.old.totalTax),
        newTotalTaxDisplay: inrDisplay(r.new.totalTax),
        savingsDisplay: inrDisplay(r.savings),
      };
    }
    case "calc_capital_gains_tax": {
      const r = calcCapitalGainsTax(schemas.calc_capital_gains_tax.parse(rawInput));
      return { ...r, taxDisplay: inrDisplay(r.tax), taxableGainDisplay: inrDisplay(r.taxableGain) };
    }
    case "project_goal": {
      const r = projectGoal(schemas.project_goal.parse(rawInput)) as Record<string, unknown>;
      const displays: Record<string, string> = {};
      for (const key of [
        "projectedCorpus",
        "inflatedTarget",
        "monthlyExpensesAtRetirement",
        "shortfall",
        "requiredMonthlySip",
        "fromSip",
        "fromExistingCorpus",
        "existingCorpusWillGrowTo",
        "inTodaysRupees",
      ]) {
        const v = r[key];
        if (typeof v === "number") displays[`${key}Display`] = inrDisplay(v);
      }
      return { ...r, ...displays };
    }
    case "get_investment_transactions": {
      const { search } = schemas.get_investment_transactions.parse(rawInput ?? {});
      const rows = await getInvestmentTransactions({ search });
      const now = Date.now();
      return rows.slice(0, 40).map((r) => ({
        date: r.date.toISOString().slice(0, 10),
        account: r.account,
        narration: r.narration,
        type: r.type,
        amount: r.amount,
        amountDisplay: inrDisplay(r.amount),
        // For a BUY row this is the holding period; for dividends/credits it
        // is simply how long ago the transaction happened.
        monthsAgo: Math.floor((now - r.date.getTime()) / (30.44 * 24 * 3600 * 1000)),
      }));
    }
    case "search_tax_rules": {
      const { query } = schemas.search_tax_rules.parse(rawInput);
      const chunks = await searchRegulatoryCorpus(query, 5);
      if (chunks.length === 0) {
        return { results: [], note: "Knowledge base unavailable or no relevant rules found." };
      }
      return {
        results: chunks.map((c) => ({ source: c.docSlug, heading: c.heading, excerpt: c.content })),
      };
    }
    default:
      // Models hallucinate plausible tool names ("project_retirement_corpus").
      // Naming the real options converts that into a self-correction instead
      // of a narrated "technical issue".
      throw new Error(
        `Unknown tool "${name}" — it does not exist. The available tools are: ` +
          "get_net_worth, get_accounts, get_transaction_summary, get_spending_by_category, " +
          "get_transactions, get_investment_transactions, get_monthly_history, get_market_brief, " +
          "calc_80c_utilization, compare_tax_regimes, calc_capital_gains_tax, project_goal, search_tax_rules. " +
          "Call the correct one (retirement/goal projections = project_goal; income/expense trend = get_monthly_history; " +
          "stock/fund purchase dates = get_investment_transactions).",
      );
  }
}
