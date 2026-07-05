import type { ConsentRequest, ConsentHandle, AccountData } from "./types";

/**
 * Every bank/AA backend must implement this interface.
 * Swap providers by changing BANK_PROVIDER in the environment.
 */
export interface BankProvider {
  requestConsent(req: ConsentRequest): Promise<ConsentHandle>;
  getConsentStatus(consentId: string): Promise<ConsentHandle>;
  fetchAccountData(consentId: string): Promise<AccountData[]>;
}
