export type FIType =
  | "DEPOSIT"         // savings / current accounts
  | "CREDIT_CARD"
  | "TERM_DEPOSIT"    // FDs
  | "RECURRING_DEPOSIT"
  | "SIP"
  | "CP"              // commercial paper
  | "GOVT_SECURITIES"
  | "EQUITIES"
  | "BONDS"
  | "DEBENTURES"
  | "MUTUAL_FUNDS"
  | "ETF"
  | "IDR"
  | "CIS"
  | "AIF"
  | "INSURANCE_POLICIES"
  | "NPS"
  | "INVIT"
  | "REIT"
  | "GSTR1_3B"
  | "OTHER";

export type ConsentStatus = "PENDING" | "ACTIVE" | "PAUSED" | "REVOKED" | "EXPIRED";

export type ConsentPurpose =
  | "WEALTH_MANAGEMENT"
  | "TAX"
  | "FINANCIAL_ADVICE"
  | "ACCOUNT_AGGREGATION";

export interface ConsentRequest {
  /** AA virtual handle of the user, e.g. user@finvu */
  customerId: string;
  purpose: ConsentPurpose;
  fiTypes: FIType[];
  dateRange: { from: Date; to: Date };
  /** How long the consent stays active, in days */
  consentDuration?: number;
}

export interface ConsentHandle {
  id: string;
  status: ConsentStatus;
  /** Redirect here to let the user approve the consent in their AA app */
  redirectUrl: string;
  createdAt: string;
  expiresAt: string;
}

export interface AccountSummary {
  accountId: string;
  fiType: FIType;
  maskedAccountNumber: string;
  ifscCode?: string;
  bankName?: string;
  balance?: number;
  /** Sanctioned limit — real AA CREDIT_CARD responses carry this. */
  creditLimit?: number;
  currency: string;
}

export interface AATransaction {
  id: string;
  date: string;       // ISO date
  amount: number;
  type: "CREDIT" | "DEBIT";
  narration: string;
  balance?: number;
  mode?: string;      // UPI, NEFT, IMPS, etc.
}

export interface AccountData extends AccountSummary {
  transactions: AATransaction[];
}

export interface AAError {
  code: string;
  message: string;
}
