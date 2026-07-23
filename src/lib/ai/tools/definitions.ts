import type Anthropic from "@anthropic-ai/sdk";

/**
 * Tool JSON schemas — single source of truth, hand-written with
 * additionalProperties:false + required so inputs validate strictly.
 * Keep descriptions prescriptive about WHEN to call each tool.
 */
export const TOOL_DEFINITIONS: Record<string, Anthropic.Tool> = {
  get_net_worth: {
    name: "get_net_worth",
    description:
      "Get the user's current total net worth across all linked accounts, plus a 12-month net-worth history. Call this whenever the user asks about their overall financial position, wealth, or progress.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  get_accounts: {
    name: "get_accounts",
    description:
      "List the user's linked financial accounts (banks, deposits, equities, EPF, credit cards) with balances. Call this when the user asks what accounts they have or where their money sits.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  get_transaction_summary: {
    name: "get_transaction_summary",
    description:
      "Get total income, total expenses, and net savings for a month. Call this for questions about how much the user earned, spent, or saved in a period.",
    input_schema: {
      type: "object",
      properties: {
        month: { type: "string", description: 'Month as "YYYY-MM". Omit for the current month.' },
      },
      required: [],
      additionalProperties: false,
    },
  },
  get_spending_by_category: {
    name: "get_spending_by_category",
    description:
      'Break down a month\'s spending by category (Food, Housing, Transport, Subscriptions, ...) with totals and percentages. ALWAYS use this — not get_transaction_summary — when the user asks WHERE their money went or what they spent it on; the summary tool only has totals, this one has the breakdown.',
    input_schema: {
      type: "object",
      properties: {
        month: { type: "string", description: 'Month as "YYYY-MM". Omit for the current month.' },
      },
      required: [],
      additionalProperties: false,
    },
  },
  get_transactions: {
    name: "get_transactions",
    description:
      "List individual transactions for a month, optionally filtered by category or merchant search. Call this when the user asks about specific purchases, merchants, or recurring charges. Returns at most 50 rows.",
    input_schema: {
      type: "object",
      properties: {
        month: { type: "string", description: 'Month as "YYYY-MM". Omit for the current month.' },
        category: { type: "string", description: "Exact category name, e.g. Food, Subscriptions." },
        search: { type: "string", description: "Case-insensitive merchant substring." },
      },
      required: [],
      additionalProperties: false,
    },
  },
  get_monthly_history: {
    name: "get_monthly_history",
    description:
      "Income vs expense totals for each of the last N months. Call this for trend questions (is spending rising, average savings rate, seasonality).",
    input_schema: {
      type: "object",
      properties: {
        months: { type: "integer", description: "How many months back (1-12). Default 6." },
      },
      required: [],
      additionalProperties: false,
    },
  },
  get_market_brief: {
    name: "get_market_brief",
    description:
      "Get live Indian market indices (Nifty 50 etc.) with a one-line commentary. Call this when the user asks about current market conditions or before commenting on market timing.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  calc_80c_utilization: {
    name: "calc_80c_utilization",
    description:
      "Compute how much of the ₹1.5L Section 80C limit the user has used this financial year (from their actual ELSS/PPF/EPF/LIC transactions) and the remaining headroom. Call this for any 80C, ELSS-vs-PPF, or tax-saving-investment question.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  compare_tax_regimes: {
    name: "compare_tax_regimes",
    description:
      "Compare old vs new Indian tax regime for FY 2025-26 given gross income and deductions; returns liability under both and the recommended regime. Call this for any old-vs-new-regime or income-tax-liability question.",
    input_schema: {
      type: "object",
      properties: {
        grossIncome: { type: "number", description: "Annual gross income in ₹." },
        deduction80C: { type: "number", description: "80C investments in ₹ (capped at 150000)." },
        deduction80D: { type: "number", description: "80D health-insurance premium in ₹." },
        otherDeductions: { type: "number", description: "HRA exemption + other old-regime deductions in ₹." },
        isSalaried: { type: "boolean", description: "Whether standard deduction applies. Default true." },
      },
      required: ["grossIncome"],
      additionalProperties: false,
    },
  },
  calc_capital_gains_tax: {
    name: "calc_capital_gains_tax",
    description:
      "Compute Indian capital-gains tax (LTCG/STCG) for equity, debt mutual funds, or property/gold given the gain and holding period. Call this for any question about tax on selling investments. ELIGIBILITY FIRST: ELSS/tax-saver funds CANNOT be redeemed before 36 months from purchase (hard lock-in — the sale is impossible, not merely taxed differently); check the user's actual purchase date via get_transactions and the lock-in rule via search_tax_rules before computing tax. Never call with placeholder values — derive the real gain and holding period from the user's data or stated figures.",
    input_schema: {
      type: "object",
      properties: {
        assetType: { type: "string", enum: ["equity", "debt_mf", "property_or_gold"] },
        gain: { type: "number", description: "Capital gain in ₹." },
        holdingMonths: { type: "integer", description: "Holding period in months." },
      },
      required: ["assetType", "gain", "holdingMonths"],
      additionalProperties: false,
    },
  },
  project_goal: {
    name: "project_goal",
    description:
      'Financial-goal math: project what a monthly SIP grows to, compute the SIP required for a target corpus, or size a retirement corpus (25x rule) and the gap. Call this for any goal, retirement, or "how much do I need to invest" question — never compute these by hand. Required per kind (use EXACTLY these parameter names): kind="retirement" needs years + annualExpenses (current annual living expenses in ₹ — monthly expenses × 12); kind="target_corpus" needs years + targetAmount; kind="project_sip" needs years + monthlySip. Always pass currentCorpus (current investments/net worth in ₹) when known.',
    input_schema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["target_corpus", "project_sip", "retirement"] },
        targetAmount: { type: "number", description: "Target in today's ₹ (target_corpus)." },
        monthlySip: { type: "number", description: "Current monthly SIP in ₹ (project_sip)." },
        currentCorpus: { type: "number", description: "Already-invested corpus in ₹." },
        years: { type: "number", description: "Years until the goal." },
        expectedReturnPct: { type: "number", description: "Expected annual return %. Default 12." },
        inflationPct: { type: "number", description: "Annual inflation %. Default 6." },
        annualExpenses: { type: "number", description: "Annual expenses in today's ₹ (retirement)." },
      },
      required: ["kind", "years"],
      additionalProperties: false,
    },
  },
  get_investment_transactions: {
    name: "get_investment_transactions",
    description:
      'Transaction history from the user\'s INVESTMENT accounts (demat/stocks, mutual funds incl. ELSS, EPF, FDs) — purchases, SIPs, contributions with dates and amounts. ALWAYS call this to find WHEN the user bought a stock or fund and what they paid, BEFORE any capital-gains holding-period math or ELSS/lock-in eligibility check. (get_transactions only covers bank/card spending and will NOT contain these.) Optional "search" filters by name, e.g. "TCS" or "ELSS".',
    input_schema: {
      type: "object",
      properties: {
        search: { type: "string", description: "Case-insensitive filter on the transaction narration, e.g. a stock or fund name." },
      },
      required: [],
      additionalProperties: false,
    },
  },
  search_tax_rules: {
    name: "search_tax_rules",
    description:
      "Semantic search over the Indian tax/regulatory knowledge base (80C, 80D, LTCG/STCG, old vs new regime, PPF/EPF/NPS rules). Call this to verify a rule, limit, or rate before stating it. Returns excerpts with source doc slugs — cite them.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What rule or limit to look up." },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
};
