export type SupplierMarketplaceDisabledReason =
  | "supplier_not_active"
  | "subscription_missing"
  | "plan_missing_feature"
  | "subscription_inactive"
  | "limit_reached";

export interface SupplierMarketplaceEntitlements {
  enabled: boolean;
  reason?: SupplierMarketplaceDisabledReason;
  listingLimit: number | null;
  currentPublishedListings: number;
  planName: string | null;
  planKey: string | null;
}
