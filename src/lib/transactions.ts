import { prisma } from "@/lib/prisma";
export { CATEGORIES, type Category } from "@/lib/transaction-categories";

export interface TransactionRow {
  id: string;
  date: Date;
  merchant: string;
  category: string;
  type: string;
  amount: number;
  icon: string | null;
  account: { name: string } | null;
}

export interface TransactionSummary {
  totalIncome: number;
  totalExpenses: number;
  net: number;
}

function monthRange(month: string): { gte: Date; lt: Date } {
  const [year, m] = month.split("-").map(Number);
  const gte = new Date(year, m - 1, 1);
  const lt = new Date(year, m, 1);
  return { gte, lt };
}

export async function getTransactions(
  userId: string,
  opts?: { search?: string; category?: string; month?: string }
): Promise<TransactionRow[]> {
  const month = opts?.month ?? currentMonth();
  const { gte, lt } = monthRange(month);

  return prisma.transaction.findMany({
    where: {
      userId,
      date: { gte, lt },
      ...(opts?.category ? { category: opts.category } : {}),
      ...(opts?.search
        ? { merchant: { contains: opts.search, mode: "insensitive" } }
        : {}),
    },
    orderBy: { date: "desc" },
    select: {
      id: true,
      date: true,
      merchant: true,
      category: true,
      type: true,
      amount: true,
      icon: true,
      account: { select: { name: true } },
    },
  });
}

export async function getTransactionSummary(
  userId: string,
  month: string
): Promise<TransactionSummary> {
  const { gte, lt } = monthRange(month);

  const rows = await prisma.transaction.findMany({
    where: { userId, date: { gte, lt } },
    select: { amount: true, type: true },
  });

  let totalIncome = 0;
  let totalExpenses = 0;
  for (const r of rows) {
    if (r.type === "income") totalIncome += r.amount;
    else totalExpenses += Math.abs(r.amount);
  }

  return { totalIncome, totalExpenses, net: totalIncome - totalExpenses };
}

export async function getSpendingByDay(
  userId: string,
  month: string
): Promise<{ day: number; amount: number }[]> {
  const { gte, lt } = monthRange(month);
  const [year, m] = month.split("-").map(Number);
  const daysInMonth = new Date(year, m, 0).getDate();

  const rows = await prisma.transaction.findMany({
    where: { userId, date: { gte, lt }, type: "expense" },
    select: { date: true, amount: true },
  });

  const dayMap = new Map<number, number>();
  for (const row of rows) {
    const day = new Date(row.date).getUTCDate();
    dayMap.set(day, (dayMap.get(day) ?? 0) + Math.abs(row.amount));
  }

  let cumulative = 0;
  return Array.from({ length: daysInMonth }, (_, i) => {
    cumulative += dayMap.get(i + 1) ?? 0;
    return { day: i + 1, amount: cumulative };
  });
}

export async function getSpendingByCategory(
  userId: string,
  month: string
): Promise<{ category: string; total: number; percentage: number }[]> {
  const { gte, lt } = monthRange(month);

  const rows = await prisma.transaction.findMany({
    where: { userId, date: { gte, lt }, type: "expense" },
    select: { category: true, amount: true },
  });

  const map = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    const abs = Math.abs(r.amount);
    map.set(r.category, (map.get(r.category) ?? 0) + abs);
    total += abs;
  }

  return Array.from(map.entries())
    .map(([category, t]) => ({
      category,
      total: t,
      percentage: total > 0 ? Math.round((t / total) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

export function prevMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  const d = new Date(year, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function nextMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  const d = new Date(year, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
