/**
 * PR-23 — Versioned off-session billing consent for marketplace subscriptions.
 */

export const MARKETPLACE_AUTO_BILLING_CONSENT_V1 = "marketplace_auto_billing_v1";

export const MARKETPLACE_AUTO_BILLING_CONSENT_TEXT_V1 =
  "You authorize Mediloop to automatically charge your selected payment method for future subscription cycles. " +
  "Prices, stock, and availability will be revalidated before each cycle. " +
  "You can pause or cancel automatic billing at any time before the next billing run. " +
  "If the price changes beyond allowed limits, Mediloop may require manual confirmation.";

export type MarketplaceBillingConsentDefinition = {
  version: string;
  text: string;
};

export const MARKETPLACE_BILLING_CONSENT_VERSIONS: Record<
  string,
  MarketplaceBillingConsentDefinition
> = {
  [MARKETPLACE_AUTO_BILLING_CONSENT_V1]: {
    version: MARKETPLACE_AUTO_BILLING_CONSENT_V1,
    text: MARKETPLACE_AUTO_BILLING_CONSENT_TEXT_V1,
  },
};

export function resolveBillingConsentVersion(
  version: string,
): MarketplaceBillingConsentDefinition | null {
  return MARKETPLACE_BILLING_CONSENT_VERSIONS[version.trim()] ?? null;
}
