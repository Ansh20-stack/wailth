export interface CategoryMeta {
  icon: string;
  color: string;
  group: "expense" | "transfer" | "income";
}

// Single source of truth for the transaction taxonomy — icons + colours match
// the category picker design. Everything (categorizer, charts, sheets, filters)
// derives from this map.
export const CATEGORY_META: Record<string, CategoryMeta> = {
  // ── Expense (each hue distinct so the charts stay legible) ──
  "Auto & transport":      { icon: "🚗", color: "#14B8A6", group: "expense" },
  "Childcare & education": { icon: "🎓", color: "#F97316", group: "expense" },
  "Custom":                { icon: "⚙️", color: "#6366F1", group: "expense" },
  "Drinks & dining":       { icon: "🍽️", color: "#06B6D4", group: "expense" },
  "Entertainment":         { icon: "🎟️", color: "#EC4899", group: "expense" },
  "Financial":             { icon: "💰", color: "#16A34A", group: "expense" },
  "Groceries":             { icon: "🛒", color: "#84CC16", group: "expense" },
  "Healthcare":            { icon: "🩺", color: "#3B82F6", group: "expense" },
  "Household":             { icon: "🏠", color: "#A855F7", group: "expense" },
  "Personal care":         { icon: "🧴", color: "#FB7185", group: "expense" },
  "Shopping":              { icon: "🛍️", color: "#F59E0B", group: "expense" },
  "Taxes":                 { icon: "🧾", color: "#0EA5E9", group: "expense" },
  "Travel & vacation":     { icon: "✈️", color: "#C026D3", group: "expense" },
  "Other":                 { icon: "📦", color: "#94A3B8", group: "expense" },
  // ── Transfer ──
  "Credit card payment":   { icon: "💳", color: "#64748B", group: "transfer" },
  "Savings transfer":      { icon: "🏦", color: "#64748B", group: "transfer" },
  "Transfer":              { icon: "🔄", color: "#64748B", group: "transfer" },
  // ── Income ──
  "Income":                { icon: "💼", color: "#22C55E", group: "income" },
};

export const CATEGORIES = Object.keys(CATEGORY_META);
export type Category = keyof typeof CATEGORY_META;

export const CATEGORY_ICONS: Record<string, string> = Object.fromEntries(
  Object.entries(CATEGORY_META).map(([name, m]) => [name, m.icon]),
);

export const CATEGORY_COLORS: Record<string, string> = Object.fromEntries(
  Object.entries(CATEGORY_META).map(([name, m]) => [name, m.color]),
);

// Transfers (and income, handled via txn type) don't count as "spending".
export const TRANSFER_CATEGORIES = new Set(
  Object.entries(CATEGORY_META)
    .filter(([, m]) => m.group === "transfer")
    .map(([name]) => name),
);
