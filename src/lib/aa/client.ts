/**
 * Public AA client — thin facade over whichever BankProvider is active.
 * Import from here everywhere; never import a provider directly.
 */
import { getBankProvider } from "./providers";
import type { ConsentRequest, ConsentHandle, AccountData } from "./types";

export async function requestConsent(req: ConsentRequest): Promise<ConsentHandle> {
  return getBankProvider().requestConsent(req);
}

export async function getConsentStatus(consentId: string): Promise<ConsentHandle> {
  return getBankProvider().getConsentStatus(consentId);
}

export async function fetchAccountData(consentId: string): Promise<AccountData[]> {
  return getBankProvider().fetchAccountData(consentId);
}
