import "dotenv/config";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter } as any);

async function main() {
  const user = await (prisma as any).user.findFirst();
  if (!user) {
    console.error("No user found. Sign up first, then re-run: npx prisma db seed");
    process.exit(1);
  }

  console.log(`Seeding for user: ${user.email}`);

  await (prisma as any).transaction.deleteMany({ where: { userId: user.id } });
  await (prisma as any).financialAccount.deleteMany({ where: { userId: user.id } });

  const hdfc = await (prisma as any).financialAccount.create({
    data: { userId: user.id, name: "HDFC Savings", type: "bank", balance: 124500 },
  });

  const axis = await (prisma as any).financialAccount.create({
    data: { userId: user.id, name: "Axis Credit Card", type: "credit_card", balance: -38450 },
  });

  const jun = (day: number) =>
    new Date(`2026-06-${String(day).padStart(2, "0")}T12:00:00Z`);

  const txs = [
    // Income
    { date: jun(1),  merchant: "Salary — Infosys",  category: "Income",        type: "income",  amount:  85000, icon: "💼", accountId: hdfc.id },
    { date: jun(14), merchant: "Freelance — Toptal", category: "Income",        type: "income",  amount:  15000, icon: "💻", accountId: hdfc.id },
    // Housing / Utilities
    { date: jun(5),  merchant: "HDFC Home Loan EMI", category: "Housing",       type: "expense", amount: -22500, icon: "🏠", accountId: hdfc.id },
    { date: jun(5),  merchant: "BESCOM Electricity",  category: "Utilities",    type: "expense", amount:  -1850, icon: "⚡", accountId: axis.id },
    { date: jun(7),  merchant: "Jio Recharge",       category: "Utilities",     type: "expense", amount:   -299, icon: "📱", accountId: axis.id },
    // Food
    { date: jun(2),  merchant: "Swiggy",             category: "Food",          type: "expense", amount:   -890, icon: "🍔", accountId: axis.id },
    { date: jun(4),  merchant: "Zomato",             category: "Food",          type: "expense", amount:   -640, icon: "🍕", accountId: axis.id },
    { date: jun(9),  merchant: "Swiggy",             category: "Food",          type: "expense", amount:  -1150, icon: "🍔", accountId: axis.id },
    { date: jun(12), merchant: "Zomato",             category: "Food",          type: "expense", amount:   -450, icon: "🍕", accountId: axis.id },
    { date: jun(16), merchant: "Swiggy",             category: "Food",          type: "expense", amount:   -780, icon: "🍔", accountId: axis.id },
    { date: jun(19), merchant: "Café Coffee Day",    category: "Food",          type: "expense", amount:   -380, icon: "☕", accountId: axis.id },
    { date: jun(22), merchant: "Zomato",             category: "Food",          type: "expense", amount:   -520, icon: "🍕", accountId: axis.id },
    { date: jun(25), merchant: "Swiggy",             category: "Food",          type: "expense", amount:   -920, icon: "🍔", accountId: axis.id },
    // Groceries
    { date: jun(3),  merchant: "Zepto",              category: "Groceries",     type: "expense", amount:   -860, icon: "🛒", accountId: axis.id },
    { date: jun(8),  merchant: "BigBasket",          category: "Groceries",     type: "expense", amount:  -2340, icon: "🧺", accountId: axis.id },
    { date: jun(15), merchant: "Zepto",              category: "Groceries",     type: "expense", amount:   -730, icon: "🛒", accountId: axis.id },
    { date: jun(21), merchant: "BigBasket",          category: "Groceries",     type: "expense", amount:  -1890, icon: "🧺", accountId: axis.id },
    // Shopping
    { date: jun(6),  merchant: "Amazon",             category: "Shopping",      type: "expense", amount:  -3499, icon: "📦", accountId: axis.id },
    { date: jun(11), merchant: "Flipkart",           category: "Shopping",      type: "expense", amount:  -1299, icon: "🛍️", accountId: axis.id },
    { date: jun(18), merchant: "Myntra",             category: "Shopping",      type: "expense", amount:  -2150, icon: "👕", accountId: axis.id },
    // Transport
    { date: jun(3),  merchant: "Petrol — HPCL",     category: "Transport",     type: "expense", amount:  -2000, icon: "⛽", accountId: hdfc.id },
    { date: jun(10), merchant: "Ola",                category: "Transport",     type: "expense", amount:   -320, icon: "🚕", accountId: axis.id },
    { date: jun(17), merchant: "Ola",                category: "Transport",     type: "expense", amount:   -275, icon: "🚕", accountId: axis.id },
    { date: jun(20), merchant: "Petrol — HPCL",     category: "Transport",     type: "expense", amount:  -2000, icon: "⛽", accountId: hdfc.id },
    // Subscriptions
    { date: jun(1),  merchant: "Netflix",            category: "Subscriptions", type: "expense", amount:   -649, icon: "🎬", accountId: axis.id },
    { date: jun(1),  merchant: "Spotify",            category: "Subscriptions", type: "expense", amount:   -119, icon: "🎵", accountId: axis.id },
    // Entertainment
    { date: jun(13), merchant: "BookMyShow",         category: "Entertainment", type: "expense", amount:   -900, icon: "🎟️", accountId: axis.id },
    // Health
    { date: jun(10), merchant: "Apollo Pharmacy",    category: "Health",        type: "expense", amount:   -620, icon: "💊", accountId: axis.id },
    { date: jun(23), merchant: "Apollo Pharmacy",    category: "Health",        type: "expense", amount:   -430, icon: "💊", accountId: axis.id },
    { date: jun(24), merchant: "Cult.fit",           category: "Health",        type: "expense", amount:  -2499, icon: "🏋️", accountId: axis.id },
  ];

  await (prisma as any).transaction.createMany({
    data: txs.map((t) => ({ ...t, userId: user.id })),
  });

  console.log(`✓ Created 2 accounts and ${txs.length} transactions for ${user.email}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await (prisma as any).$disconnect(); pool.end(); });
