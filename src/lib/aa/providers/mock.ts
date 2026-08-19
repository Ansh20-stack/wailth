/**
 * MockBankProvider — 12 months of realistic Indian financial data.
 * Covers Aug 2025 – Jul 2026 across 5 accounts.
 *
 * Switch to FinvuSandboxProvider by changing BANK_PROVIDER in .env.local.
 * No frontend code changes needed.
 */

import type { BankProvider } from "../provider";
import type {
  AccountData,
  AATransaction,
  ConsentHandle,
  ConsentRequest,
} from "../types";

// ─── helpers ──────────────────────────────────────────────────────────────────

const MOCK_CONSENT_ID = "mock_consent_sandbox_001";

/** ISO timestamp for a specific calendar date at a given hour (IST approximation). */
function dt(year: number, month: number, day: number, hour = 10): string {
  return new Date(year, month - 1, day, hour, 0, 0, 0).toISOString();
}

/**
 * Deterministic pseudo-random integer in [min, max].
 * seed should be something unique per slot (year*1000 + month*100 + offset).
 */
function rand(min: number, max: number, seed: number): number {
  const s = Math.sin(seed * 9301 + 49297) * 233280;
  return min + Math.round((s - Math.floor(s)) * (max - min));
}

let _id = 0;
function tx(
  date: string,
  amount: number,
  type: "CREDIT" | "DEBIT",
  narration: string,
  mode = "UPI",
  balance?: number,
): AATransaction {
  return { id: `mock_${String(++_id).padStart(5, "0")}`, date, amount, type, narration, mode, balance };
}

// ─── month list ───────────────────────────────────────────────────────────────

/**
 * Rolling window, oldest → newest, always ending at the current month.
 *
 * This used to be a hardcoded list of literals, which meant the whole app
 * silently emptied the moment the wall clock passed the last entry: every
 * surface keys off `currentMonth()`, so a month with no generated rows renders
 * as zero spend, an empty calendar and "no transactions". Deriving the window
 * from today removes that cliff entirely.
 *
 * Events are anchored two different ways, deliberately:
 *   - seasonal ones (Diwali, Christmas, Ugadi) key off CALENDAR month, so they
 *     stay semantically right whenever the window happens to cover them;
 *   - structural ones (equity buys, the ELSS lumpsum, the phone EMI) key off
 *     window OFFSET, so they always sit at the same relative age — the ELSS
 *     lock-in stays mid-term rather than drifting out of the window.
 */
const WINDOW_MONTHS = 13;

function buildWindow(): { year: number; month: number }[] {
  const now = new Date();
  const out: { year: number; month: number }[] = [];
  for (let i = WINDOW_MONTHS - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  return out;
}

const MONTHS: { year: number; month: number }[] = buildWindow();

/** Index into MONTHS where the month equals the given year/month. */
function monthIdx(year: number, month: number): number {
  return MONTHS.findIndex((m) => m.year === year && m.month === month);
}

/** True when this month sits at the given offset from the window start. */
const ELSS_OFFSET = 7;

/**
 * Equity purchases, as window offsets. Each one needs TWO rows to be
 * internally consistent: money leaving the bank, and the position appearing in
 * the demat account. Emitting only the latter makes net worth grow out of
 * nowhere, which any balance reconstruction will surface.
 */
const EQUITY_BUYS: { offset: number; day: number; amount: number; narration: string }[] = [
  { offset: 0, day: 15, amount: 41_200, narration: "BUY/TCS/10 SHARES @ ₹4,120.00/NSE" },
  { offset: 1, day: 10, amount: 25_200, narration: "BUY/HDFCBANK/15 SHARES @ ₹1,680.00/NSE" },
  { offset: 3, day: 18, amount: 18_700, narration: "BUY/INFY/5 SHARES @ ₹3,740.00/NSE" },
  { offset: 6, day: 5, amount: 8_250, narration: "BUY/RELIANCE/3 SHARES @ ₹2,750.00/NSE" },
  { offset: 9, day: 12, amount: 16_800, narration: "BUY/HDFCBANK/10 SHARES @ ₹1,680.00/NSE" },
];

function atOffset(year: number, month: number, offset: number): boolean {
  return monthIdx(year, month) === offset;
}

/**
 * True for the FIRST month in the window with this calendar month. A 13-month
 * window repeats its boundary month, so without this a seasonal event would
 * fire twice in one year of statements.
 */
function isSeason(year: number, month: number, calendarMonth: number): boolean {
  if (month !== calendarMonth) return false;
  return MONTHS.findIndex((m) => m.month === calendarMonth) === monthIdx(year, month);
}

// Samsung Galaxy A54 EMI on Bajaj Finserv — taken 2 months into the window,
// still running.
function hasEMI(year: number, month: number): boolean {
  return monthIdx(year, month) >= 2;
}

// FD interest posts quarterly: offsets 2, 5, 8 and 11 of the window.
function hasFDInterest(year: number, month: number): boolean {
  const idx = monthIdx(year, month);
  return idx >= 2 && (idx - 2) % 3 === 0;
}

// All months are generated with full data — this is a sandbox, not a live feed.
function isPartial(_year: number, _month: number): boolean {
  return false;
}

// ─── food / grocery merchant pools ────────────────────────────────────────────

const FOOD_MERCHANTS = [
  { narration: "UPI/SWIGGY@ICICI/FOOD ORDER", name: "Swiggy" },
  { narration: "UPI/ZOMATO@AXISBANK/FOOD ORDER", name: "Zomato" },
  { narration: "UPI/SWIGGY@ICICI/INSTAMART ORDER", name: "Swiggy Instamart" },
];

const GROCERY_MERCHANTS = [
  { narration: "UPI/BIGBASKET@YESB/GROCERY ORDER", name: "BigBasket" },
  { narration: "UPI/ZEPTO@ICICI/QUICK COMMERCE", name: "Zepto" },
  { narration: "UPI/BLINKIT@AXISBANK/QUICK COMMERCE", name: "Blinkit" },
];

// ─── HDFC Savings ─────────────────────────────────────────────────────────────

function hdfcMonthTxs(year: number, month: number): AATransaction[] {
  const out: AATransaction[] = [];
  const partial = isPartial(year, month);
  const seed = year * 1000 + month * 10;

  // Day 1: Salary
  out.push(tx(dt(year, month, 1, 9), 85_000, "CREDIT",
    `NEFT/INFBPO/SALARY ${new Date(year, month - 1).toLocaleString("en-IN", { month: "short" }).toUpperCase()} ${year}/INFOSYS BPO LTD`,
    "NEFT",
  ));

  if (partial) return out; // Jul 2026 — only salary on day 1

  // Day 1: Rent (UPI same day, different hour)
  out.push(tx(dt(year, month, 1, 14), 22_000, "DEBIT",
    "UPI/9876543210/RENT/LANDLORD.RAMESH@OKICICI", "UPI"));

  // Day 3: Subscriptions
  out.push(tx(dt(year, month, 3, 8), 649, "DEBIT",
    "UPI/NETFLIX.COM@ICICI/MONTHLY SUBSCRIPTION", "UPI"));
  out.push(tx(dt(year, month, 3, 8), 119, "DEBIT",
    "UPI/SPOTIFY@ICICI/MONTHLY SUBSCRIPTION", "UPI"));

  // Day 4: Jio recharge
  out.push(tx(dt(year, month, 4, 9), 299, "DEBIT",
    "UPI/JIOPREPAID@JIO/PREPAID RECHARGE", "UPI"));

  // Day 5: SIPs (auto-debit)
  out.push(tx(dt(year, month, 5, 7), 5_000, "DEBIT",
    "UPI/NIPPON.AMC@NSDL/SIP NIFTY 50 INDEX FUND", "UPI"));
  out.push(tx(dt(year, month, 5, 7), 3_000, "DEBIT",
    "UPI/MIRAE.AMC@AXIS/SIP LARGE CAP FUND", "UPI"));

  // Day 7: Samsung EMI (Oct 2025 onwards)
  if (hasEMI(year, month)) {
    out.push(tx(dt(year, month, 7, 10), 4_999, "DEBIT",
      "EMI/SAMSUNG GALAXY A54 5G/BAJAJ FINSERV AUTO-DEBIT", "NACH"));
  }

  // Day 5: FD interest (quarterly)
  if (hasFDInterest(year, month)) {
    out.push(tx(dt(year, month, 5, 11), 3_600, "CREDIT",
      "NEFT/ICICI/FD INT CR/FD NO 005681234/ICICI BANK LTD", "NEFT"));
  }

  // Day 10–15: Electricity (BESCOM)
  const bescomAmt = rand(850, 1480, seed + 1);
  out.push(tx(dt(year, month, 12, 10), bescomAmt, "DEBIT",
    `UPI/BESCOM@KPCL/ELECTRICITY BILL`, "UPI"));

  // Day 14: Water bill
  out.push(tx(dt(year, month, 14, 10), 295, "DEBIT",
    "UPI/BWSSB@GOV/WATER BILL PAYMENT", "UPI"));

  // Petrol — day 8 and day 22
  out.push(tx(dt(year, month, 8, 18), 2_500, "DEBIT",
    "UPI/HPCLFUEL@HPCL/FUEL PURCHASE", "UPI"));
  out.push(tx(dt(year, month, 22, 18), 2_500, "DEBIT",
    "UPI/IOCL@BPCL/FUEL PURCHASE", "UPI"));

  // Food orders (6–9 per month)
  const foodCount = rand(6, 9, seed + 2);
  const foodDays = [6, 9, 11, 13, 16, 18, 20, 24, 27].slice(0, foodCount);
  foodDays.forEach((day, i) => {
    const m = FOOD_MERCHANTS[(seed + i) % FOOD_MERCHANTS.length];
    const amt = rand(240, 620, seed + 20 + i);
    out.push(tx(dt(year, month, day, 19 + (i % 3)), amt, "DEBIT", m.narration, "UPI"));
  });

  // Groceries (3–5 per month)
  const grocCount = rand(3, 5, seed + 3);
  const grocDays = [7, 14, 21, 28].slice(0, grocCount);
  grocDays.forEach((day, i) => {
    const m = GROCERY_MERCHANTS[(seed + i) % GROCERY_MERCHANTS.length];
    const amt = rand(800, 2_400, seed + 30 + i);
    out.push(tx(dt(year, month, day, 11), amt, "DEBIT", m.narration, "UPI"));
  });

  // OLA/Uber rides (2–4 per month)
  const rideCount = rand(2, 4, seed + 4);
  const rideDays = [10, 17, 23, 29].slice(0, rideCount);
  rideDays.forEach((day, i) => {
    const amt = rand(190, 450, seed + 40 + i);
    out.push(tx(dt(year, month, day, 20), amt, "DEBIT",
      "UPI/OLA@AXISBANK/RIDE BOOKING", "UPI"));
  });

  // ATM withdrawal (1–2 per month)
  out.push(tx(dt(year, month, 19, 15), rand(3_000, 5_000, seed + 5), "DEBIT",
    "ATM WDL/HDFC ATM/KORAMANGALA 6TH BLK/BENGALURU", "ATM"));

  // ── Month-specific events ──

  // Oct 2025 — YouTube Premium annual
  if (isSeason(year, month, 10)) {
    out.push(tx(dt(year, 10, 11, 9), 1_490, "DEBIT",
      "UPI/GOOGLEPAY@GOOGLE/YOUTUBE PREMIUM ANNUAL", "UPI"));
  }

  // Nov 2025 — Diwali gifts + shopping
  if (isSeason(year, month, 11)) {
    out.push(tx(dt(year, 11, 2, 14), 3_200, "DEBIT",
      "UPI/AMAZON@AMAZONPAY/DIWALI GIFTS", "UPI"));
    out.push(tx(dt(year, 11, 3, 16), 5_500, "DEBIT",
      "UPI/MYNTRA@ICICI/FESTIVE SALE SHOPPING", "UPI"));
    out.push(tx(dt(year, 11, 5, 12), 1_800, "DEBIT",
      "UPI/SWIGGY@ICICI/DIWALI HAMPER", "UPI"));
    // Bonus from Infosys for festive
    out.push(tx(dt(year, 11, 4, 9), 10_000, "CREDIT",
      "NEFT/INFBPO/DIWALI BONUS/INFOSYS BPO LTD", "NEFT"));
  }

  // Dec 2025 — Goa trip cash + petrol
  if (isSeason(year, month, 12)) {
    out.push(tx(dt(year, 12, 20, 14), 8_000, "DEBIT",
      "ATM WDL/SBI ATM/GOA PANAJI/GOA", "ATM"));
    out.push(tx(dt(year, 12, 21, 10), 3_200, "DEBIT",
      "UPI/IOCL@BPCL/FUEL GOA ROAD TRIP", "UPI"));
    out.push(tx(dt(year, 12, 25, 9), 4_500, "DEBIT",
      "UPI/ZOMATO@AXISBANK/CHRISTMAS DINNER", "UPI"));
    // Year-end bonus
    out.push(tx(dt(year, 12, 26, 9), 15_000, "CREDIT",
      "NEFT/INFBPO/YEAR END BONUS/INFOSYS BPO LTD", "NEFT"));
  }

  // Jan 2026 — LIC premium (annual)
  if (isSeason(year, month, 1)) {
    out.push(tx(dt(year, 1, 8, 10), 18_000, "DEBIT",
      "NACH/LIC OF INDIA/POLICY 987654321/ANNUAL PREMIUM", "NACH"));
  }

  // Feb 2026 — Valentine's dinner
  if (isSeason(year, month, 2)) {
    out.push(tx(dt(year, 2, 14, 20), 3_500, "DEBIT",
      "UPI/ZOMATO@AXISBANK/VALENTINES DINEOUT", "UPI"));
  }

  // Funding leg for each equity purchase — the debit that pays for the demat
  // rows in zerodhaMonthTxs. categorize() reads "zerodha" as a savings
  // transfer, so this is never counted as spending.
  for (const buy of EQUITY_BUYS) {
    if (!atOffset(year, month, buy.offset)) continue;
    out.push(tx(dt(year, month, buy.day, 9), buy.amount, "DEBIT",
      "UPI/ZERODHA.BROKING@ICICI/FUNDS TRANSFER TO TRADING ACCOUNT", "UPI"));
  }

  // ELSS tax-saving lumpsum — offset 7, so it stays inside its 36-month
  // lock-in whenever the window rolls (lockin.ts reads this purchase date).
  if (atOffset(year, month, ELSS_OFFSET)) {
    out.push(tx(dt(year, month, 25, 10), 50_000, "DEBIT",
      "UPI/AXISMF@AXIS/ELSS TAX SAVER FUND LUMPSUM", "UPI"));
  }

  // Apr 2026 — Ugadi shopping
  if (isSeason(year, month, 4)) {
    out.push(tx(dt(year, 4, 1, 11), 4_200, "DEBIT",
      "UPI/AMAZON@AMAZONPAY/UGADI SHOPPING", "UPI"));
  }

  // May 2026 — Apollo pharmacy (health)
  if (isSeason(year, month, 5)) {
    out.push(tx(dt(year, 5, 10, 12), 4_500, "DEBIT",
      "UPI/APOLLO247@ICICI/PHARMACY & CONSULTATION", "UPI"));
  }

  // Occasional peer transfers (random months)
  if (seed % 3 === 0) {
    out.push(tx(dt(year, month, 25, 21), rand(1_000, 3_000, seed + 60), "DEBIT",
      `UPI/${9980000000 + (seed % 99999)}/FRIEND SPLIT/PAYBACK`, "UPI"));
  }
  if (seed % 4 === 1) {
    out.push(tx(dt(year, month, 28, 18), rand(500, 2_000, seed + 61), "CREDIT",
      `UPI/${9900000000 + (seed % 88888)}/FRIEND PAYBACK/RECEIVED`, "UPI"));
  }

  return out;
}

// ─── Axis Credit Card ─────────────────────────────────────────────────────────

const CC_VENUES = [
  { narration: "STARBUCKS/HSR LAYOUT BENGALURU", category: "dining" },
  { narration: "BARBEQUE NATION/INDIRANAGAR BENGALURU", category: "dining" },
  { narration: "SOCIAL/KORAMANGALA BENGALURU", category: "dining" },
  { narration: "NYKAA.COM/BEAUTY", category: "shopping" },
  { narration: "MYNTRA.COM/FASHION", category: "shopping" },
  { narration: "CROMA/FORUM MALL BENGALURU", category: "electronics" },
  { narration: "DECATHLON/WHITEFIELD BENGALURU", category: "sports" },
  { narration: "ZARA/PHOENIX MARKETCITY BENGALURU", category: "fashion" },
];

const CC_AMOUNTS: Record<string, [number, number]> = {
  dining: [480, 1_800],
  shopping: [1_200, 4_500],
  electronics: [1_500, 8_000],
  sports: [800, 3_500],
  fashion: [1_200, 5_000],
};

function axisMonthTxs(year: number, month: number): AATransaction[] {
  const out: AATransaction[] = [];
  if (isPartial(year, month)) return out;
  const seed = year * 1000 + month * 10 + 1;

  // Previous month payment credit
  const prevPayment = rand(18_000, 28_000, seed);
  out.push(tx(dt(year, month, 10, 11), prevPayment, "CREDIT",
    "PAYMENT RECEIVED – THANK YOU/NEFT", "NEFT"));

  // 3–5 POS transactions
  const txCount = rand(3, 5, seed + 1);
  const days = [5, 9, 14, 19, 24].slice(0, txCount);
  days.forEach((day, i) => {
    const venue = CC_VENUES[(seed + i) % CC_VENUES.length];
    const [lo, hi] = CC_AMOUNTS[venue.category];
    const amt = rand(lo, hi, seed + 10 + i);
    out.push(tx(dt(year, month, day, 19 + (i % 4)), amt, "DEBIT", venue.narration, "POS"));
  });

  // ── Month-specific CC events ──

  // Diwali CC shopping
  if (isSeason(year, month, 11)) {
    out.push(tx(dt(year, 11, 1, 15), 12_500, "DEBIT",
      "AMAZON.IN/DIWALI SALE ELECTRONICS", "ONLINE"));
    out.push(tx(dt(year, 11, 6, 12), 7_200, "DEBIT",
      "SAMSUNG AUTHORISED STORE/WHITEFIELD BENGALURU", "POS"));
  }

  // Goa hotel + flight
  if (isSeason(year, month, 12)) {
    out.push(tx(dt(year, 12, 10, 9), 14_500, "DEBIT",
      "MAKEMYTRIP/GOA RETURN FLIGHT 2 PAX", "ONLINE"));
    out.push(tx(dt(year, 12, 20, 15), 9_800, "DEBIT",
      "TREEBO HOTELS/GOA CANDOLIM/2 NIGHTS", "ONLINE"));
  }

  // Valentine's gifts on CC
  if (isSeason(year, month, 2)) {
    out.push(tx(dt(year, 2, 13, 14), 4_800, "DEBIT",
      "TANISHQ/ORION MALL BENGALURU", "POS"));
  }

  // Annual physical / health check
  if (isSeason(year, month, 4)) {
    out.push(tx(dt(year, 4, 15, 9), 3_200, "DEBIT",
      "APOLLO HOSPITAL/JAYANAGAR BENGALURU", "POS"));
  }

  return out;
}

// ─── ICICI Fixed Deposit ───────────────────────────────────────────────────────

function iciciFDTxs(): AATransaction[] {
  // Only interest credits — the principal predates the window and stays put,
  // which is why the portfolio page refuses to quote a return on this account.
  return MONTHS.filter((m) => hasFDInterest(m.year, m.month)).map((m) =>
    tx(
      dt(m.year, m.month, 5, 11),
      3_600,
      "CREDIT",
      `FD INT CR/FD NO 005681234/PERIOD ${m.year}-${String(m.month).padStart(2, "0")}/ICICI BANK`,
      "INTERNAL",
    ),
  );
}

// ─── Zerodha (Demat + MF) ─────────────────────────────────────────────────────

function zerodhaMonthTxs(year: number, month: number): AATransaction[] {
  const out: AATransaction[] = [];
  if (isPartial(year, month)) return out;

  // SIP unit allocations (credit = units received)
  out.push(tx(dt(year, month, 7, 9), 5_000, "DEBIT",
    "SIP/NIPPON INDIA NIFTY 50 INDEX FUND DIRECT-G", "SIP"));
  out.push(tx(dt(year, month, 7, 9), 3_000, "DEBIT",
    "SIP/MIRAE ASSET LARGE & MIDCAP FUND DIRECT-G", "SIP"));

  // Purchase leg — paired with the bank debit in hdfcMonthTxs. Prices are the
  // sample purchase prices; see holding-detail-sheet.tsx on why these are
  // never reconciled against live quotes.
  for (const buy of EQUITY_BUYS) {
    if (!atOffset(year, month, buy.offset)) continue;
    out.push(tx(dt(year, month, buy.day, 10), buy.amount, "DEBIT", buy.narration, "EQUITY"));
  }

  // ELSS lumpsum — purchase leg for the bank debit at the same offset. Kept
  // separate from EQUITY_BUYS because it is a fund, and it is the holding
  // lockin.ts asserts on.
  if (atOffset(year, month, ELSS_OFFSET)) {
    out.push(tx(dt(year, month, 25, 10), 50_000, "DEBIT",
      "BUY/AXISMF/ELSS TAX SAVER FUND DIRECT-G LUMPSUM", "MF"));
  }

  // TCS dividends, quarterly from offset 3 (that position opens at offset 0)
  const divIdx = monthIdx(year, month);
  if (divIdx >= 3 && (divIdx - 3) % 3 === 0) {
    out.push(tx(dt(year, month, 20, 10), 850, "CREDIT",
      "DIVIDEND/TCS/INTERIM DIV ₹85/SHARE/10 SHARES", "DIVIDEND"));
  }
  // One INFY final dividend, after that position exists (offset 3)
  if (atOffset(year, month, 7)) {
    out.push(tx(dt(year, month, 15, 10), 450, "CREDIT",
      "DIVIDEND/INFY/FINAL DIV ₹90/SHARE/5 SHARES", "DIVIDEND"));
  }

  return out;
}

// ─── EPFO ─────────────────────────────────────────────────────────────────────

function epfMonthTxs(year: number, month: number): AATransaction[] {
  if (isPartial(year, month)) return [];
  return [
    tx(
      dt(year, month, 15, 12),
      10_200,
      "CREDIT",
      `EPF CONTRIBUTION/EMP+EMPLOYER/${new Date(year, month - 1).toLocaleString("en-IN", { month: "short" }).toUpperCase()} ${year}/UAN 100512345678`,
      "NACH",
    ),
  ];
}

// ─── assemble all accounts ────────────────────────────────────────────────────

function buildHDFC(): AccountData {
  const txs: AATransaction[] = [];
  for (const { year, month } of MONTHS) {
    txs.push(...hdfcMonthTxs(year, month));
  }
  return {
    accountId: "hdfc-savings-4821",
    fiType: "DEPOSIT",
    maskedAccountNumber: "XXXX XXXX 4821",
    ifscCode: "HDFC0001234",
    bankName: "HDFC Bank",
    balance: 124_350.75,
    currency: "INR",
    transactions: txs.sort((a, b) => b.date.localeCompare(a.date)),
  };
}

function buildAxisCC(): AccountData {
  const txs: AATransaction[] = [];
  for (const { year, month } of MONTHS) {
    txs.push(...axisMonthTxs(year, month));
  }
  return {
    accountId: "axis-cc-7714",
    fiType: "CREDIT_CARD",
    maskedAccountNumber: "XXXX XXXX XXXX 7714",
    bankName: "Axis Bank",
    balance: -23_450,
    creditLimit: 1_50_000,
    currency: "INR",
    transactions: txs.sort((a, b) => b.date.localeCompare(a.date)),
  };
}

function buildICICIFD(): AccountData {
  return {
    accountId: "icici-fd-5681",
    fiType: "TERM_DEPOSIT",
    maskedAccountNumber: "FD-005681234",
    bankName: "ICICI Bank",
    balance: 2_03_600, // principal ₹2L + accrued interest
    currency: "INR",
    transactions: iciciFDTxs().sort((a, b) => b.date.localeCompare(a.date)),
  };
}

function buildZerodha(): AccountData {
  const txs: AATransaction[] = [];
  for (const { year, month } of MONTHS) {
    txs.push(...zerodhaMonthTxs(year, month));
  }
  return {
    accountId: "zerodha-demat-8823",
    fiType: "EQUITIES",
    maskedAccountNumber: "IN301549-23456789",
    bankName: "Zerodha Broking Ltd",
    // TCS ₹41.2K + HDFC ₹42K + INFY ₹18.7K + REL ₹8.25K + SIPs + ELSS
    balance: 3_14_600,
    currency: "INR",
    transactions: txs.sort((a, b) => b.date.localeCompare(a.date)),
  };
}

function buildEPF(): AccountData {
  const txs: AATransaction[] = [];
  for (const { year, month } of MONTHS) {
    txs.push(...epfMonthTxs(year, month));
  }
  return {
    accountId: "epfo-uan-100512",
    fiType: "NPS",
    maskedAccountNumber: "UAN-100512345678",
    bankName: "EPFO",
    // Prior balance + 11 complete months × ₹10,200 + interest
    balance: 3_07_400,
    currency: "INR",
    transactions: txs.sort((a, b) => b.date.localeCompare(a.date)),
  };
}

// ─── provider ─────────────────────────────────────────────────────────────────

export class MockBankProvider implements BankProvider {
  async requestConsent(_req: ConsentRequest): Promise<ConsentHandle> {
    const base = process.env.AA_REDIRECT_URL ?? "http://localhost:3000/api/aa/callback";
    return {
      id: MOCK_CONSENT_ID,
      status: "PENDING",
      redirectUrl: `${base}?consentId=${MOCK_CONSENT_ID}&status=ACTIVE`,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    };
  }

  async getConsentStatus(consentId: string): Promise<ConsentHandle> {
    return {
      id: consentId,
      status: "ACTIVE",
      redirectUrl: "",
      createdAt: new Date(Date.now() - 60_000).toISOString(),
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
    };
  }

  async fetchAccountData(_consentId: string): Promise<AccountData[]> {
    // Reset ID counter so each call produces identical IDs (deterministic)
    _id = 0;
    const accounts = [buildHDFC(), buildAxisCC(), buildICICIFD(), buildZerodha(), buildEPF()];

    // A real AA never returns future-dated transactions, so the newest month is
    // always month-to-date. Generators emit whole months; this trims the tail.
    const now = new Date().toISOString();
    return accounts.map((a) => ({
      ...a,
      transactions: a.transactions.filter((t) => t.date <= now),
    }));
  }
}
