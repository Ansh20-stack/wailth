/**
 * Pure Indian income-tax calculators, FY 2025-26 (AY 2026-27).
 * No I/O — deterministic math the synthesis model can trust.
 */

const CESS = 0.04;

interface Slab {
  upTo: number; // upper bound of the slab (Infinity for the last)
  rate: number;
}

// New regime FY 2025-26
const NEW_REGIME_SLABS: Slab[] = [
  { upTo: 400_000, rate: 0 },
  { upTo: 800_000, rate: 0.05 },
  { upTo: 1_200_000, rate: 0.1 },
  { upTo: 1_600_000, rate: 0.15 },
  { upTo: 2_000_000, rate: 0.2 },
  { upTo: 2_400_000, rate: 0.25 },
  { upTo: Infinity, rate: 0.3 },
];

// Old regime (below 60 years)
const OLD_REGIME_SLABS: Slab[] = [
  { upTo: 250_000, rate: 0 },
  { upTo: 500_000, rate: 0.05 },
  { upTo: 1_000_000, rate: 0.2 },
  { upTo: Infinity, rate: 0.3 },
];

function slabTax(taxable: number, slabs: Slab[]): number {
  let tax = 0;
  let lower = 0;
  for (const { upTo, rate } of slabs) {
    if (taxable <= lower) break;
    tax += (Math.min(taxable, upTo) - lower) * rate;
    lower = upTo;
  }
  return tax;
}

export interface RegimeComparisonInput {
  grossIncome: number;
  /** 80C-eligible investments (PPF/ELSS/EPF/LIC...), capped at 1.5L. Old regime only. */
  deduction80C?: number;
  /** 80D health-insurance premiums. Old regime only. */
  deduction80D?: number;
  /** HRA exemption + other Chapter VI-A deductions the user claims. Old regime only. */
  otherDeductions?: number;
  /** Salaried → standard deduction applies (₹50k old / ₹75k new). */
  isSalaried?: boolean;
}

export interface RegimeResult {
  regime: "old" | "new";
  taxableIncome: number;
  taxBeforeCess: number;
  rebate87A: number;
  cess: number;
  totalTax: number;
}

export function compareTaxRegimes(input: RegimeComparisonInput): {
  old: RegimeResult;
  new: RegimeResult;
  recommended: "old" | "new";
  savings: number;
} {
  const salaried = input.isSalaried ?? true;

  // Old regime
  const oldDeductions =
    (salaried ? 50_000 : 0) +
    Math.min(input.deduction80C ?? 0, 150_000) +
    Math.min(input.deduction80D ?? 0, 100_000) +
    (input.otherDeductions ?? 0);
  const oldTaxable = Math.max(0, input.grossIncome - oldDeductions);
  let oldTax = slabTax(oldTaxable, OLD_REGIME_SLABS);
  const oldRebate = oldTaxable <= 500_000 ? Math.min(oldTax, 12_500) : 0;
  oldTax -= oldRebate;
  const oldResult: RegimeResult = {
    regime: "old",
    taxableIncome: oldTaxable,
    taxBeforeCess: oldTax,
    rebate87A: oldRebate,
    cess: Math.round(oldTax * CESS),
    totalTax: Math.round(oldTax * (1 + CESS)),
  };

  // New regime (no Chapter VI-A; ₹75k standard deduction; 87A up to ₹12L income)
  const newTaxable = Math.max(0, input.grossIncome - (salaried ? 75_000 : 0));
  let newTax = slabTax(newTaxable, NEW_REGIME_SLABS);
  const newRebate = newTaxable <= 1_200_000 ? Math.min(newTax, 60_000) : 0;
  newTax -= newRebate;
  const newResult: RegimeResult = {
    regime: "new",
    taxableIncome: newTaxable,
    taxBeforeCess: newTax,
    rebate87A: newRebate,
    cess: Math.round(newTax * CESS),
    totalTax: Math.round(newTax * (1 + CESS)),
  };

  const recommended = oldResult.totalTax <= newResult.totalTax ? "old" : "new";
  return {
    old: oldResult,
    new: newResult,
    recommended,
    savings: Math.abs(oldResult.totalTax - newResult.totalTax),
  };
}

export interface CapitalGainsInput {
  assetType: "equity" | "debt_mf" | "property_or_gold";
  gain: number;
  holdingMonths: number;
}

export function calcCapitalGainsTax(input: CapitalGainsInput): {
  classification: "STCG" | "LTCG";
  taxableGain: number;
  rate: string;
  tax: number;
  notes: string;
} {
  const { assetType, gain, holdingMonths } = input;

  if (assetType === "equity") {
    const isLong = holdingMonths >= 12;
    if (isLong) {
      const taxable = Math.max(0, gain - 125_000);
      return {
        classification: "LTCG",
        taxableGain: taxable,
        rate: "12.5% above ₹1.25L exemption",
        tax: Math.round(taxable * 0.125 * (1 + CESS)),
        notes:
          "Equity/equity-MF held ≥12 months. First ₹1.25L of LTCG per FY is exempt (Sec 112A). Tax includes 4% cess.",
      };
    }
    return {
      classification: "STCG",
      taxableGain: gain,
      rate: "20%",
      tax: Math.round(gain * 0.2 * (1 + CESS)),
      notes: "Equity held <12 months taxed at 20% (Sec 111A). Includes 4% cess.",
    };
  }

  if (assetType === "debt_mf") {
    return {
      classification: holdingMonths >= 24 ? "LTCG" : "STCG",
      taxableGain: gain,
      rate: "slab rate",
      tax: 0,
      notes:
        "Debt MFs bought after Apr 2023 are taxed at your income slab rate regardless of holding period — add this gain to income in the regime comparison.",
    };
  }

  // property_or_gold
  const isLong = holdingMonths >= 24;
  if (isLong) {
    return {
      classification: "LTCG",
      taxableGain: gain,
      rate: "12.5% (no indexation)",
      tax: Math.round(gain * 0.125 * (1 + CESS)),
      notes:
        "Property/gold held ≥24 months: 12.5% without indexation (post-July 2024 rules). Includes 4% cess.",
    };
  }
  return {
    classification: "STCG",
    taxableGain: gain,
    rate: "slab rate",
    tax: 0,
    notes: "Held <24 months — taxed at your slab rate; add to income in the regime comparison.",
  };
}

export const LIMIT_80C = 150_000;
