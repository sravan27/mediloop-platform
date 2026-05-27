/** Subscription-gated pharmacy marketplace publishing entitlements. */

export type PharmacyMarketplaceDisabledReason =
  | "subscription_missing"
  | "plan_missing_feature"
  | "subscription_inactive"
  | "limit_reached";

export interface PharmacyMarketplaceEntitlements {
  enabled: boolean;
  reason?: PharmacyMarketplaceDisabledReason;
  listingLimit: number | null;
  currentPublishedListings: number;
  planName: string | null;
  planKey: string | null;
}
