import type { BankProvider } from "../provider";
import { MockBankProvider } from "./mock";

/**
 * Returns the active BankProvider based on the BANK_PROVIDER env var.
 *
 *   BANK_PROVIDER=mock              → MockBankProvider (default, no credentials needed)
 *   BANK_PROVIDER=finvu-sandbox     → FinvuSandboxProvider (not yet implemented)
 *
 * The public API (requestConsent / getConsentStatus / fetchAccountData) is
 * identical for every provider, so the frontend never needs to change.
 */
export function getBankProvider(): BankProvider {
  const name = process.env.BANK_PROVIDER ?? "mock";

  switch (name) {
    case "mock":
      return new MockBankProvider();

    case "finvu-sandbox":
      throw new Error(
        'FinvuSandboxProvider is not yet implemented. Set BANK_PROVIDER=mock to use the built-in sandbox.'
      );

    default:
      throw new Error(
        `Unknown BANK_PROVIDER: "${name}". Valid options: mock, finvu-sandbox`
      );
  }
}
