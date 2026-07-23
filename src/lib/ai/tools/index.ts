import type Anthropic from "@anthropic-ai/sdk";
import type { AgentKey } from "../types";
import { TOOL_DEFINITIONS } from "./definitions";

export { executeTool } from "./handlers";

const TOOL_SUBSETS: Record<AgentKey, string[]> = {
  forecasting: [
    "compare_tax_regimes",
    "get_monthly_history",
    "get_net_worth",
    "get_transaction_summary",
    "project_goal",
    "search_tax_rules",
  ],
  investment: [
    "calc_80c_utilization",
    "calc_capital_gains_tax",
    "compare_tax_regimes",
    "get_accounts",
    "get_investment_transactions", // purchase dates for holding-period/lock-in checks
    "get_market_brief",
    "get_monthly_history", // income estimation for the regime-first rule
    "get_net_worth",
    "project_goal",
    "search_tax_rules",
  ],
  spending: [
    "get_monthly_history",
    "get_spending_by_category",
    "get_transaction_summary",
    "get_transactions",
  ],
  general: Object.keys(TOOL_DEFINITIONS),
};

/**
 * Tools for an agent, in sorted order — tools render at cache position 0,
 * so serialization must be byte-stable across requests.
 */
export function toolsFor(agent: AgentKey): Anthropic.Tool[] {
  return [...TOOL_SUBSETS[agent]].sort().map((name) => TOOL_DEFINITIONS[name]);
}
