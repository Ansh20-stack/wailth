export const CATEGORIES = [
  "Food",
  "Groceries",
  "Housing",
  "Shopping",
  "Transport",
  "Entertainment",
  "Subscriptions",
  "Health",
  "Utilities",
  "Income",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];
