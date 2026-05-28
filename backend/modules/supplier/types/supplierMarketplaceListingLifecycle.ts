export const SUPPLIER_MARKETPLACE_LISTING_STATUSES = [
  "draft",
  "pending_review",
  "published",
  "unpublished",
  "rejected",
] as const;

export type SupplierMarketplaceListingStatus =
  (typeof SUPPLIER_MARKETPLACE_LISTING_STATUSES)[number];

export const SUPPLIER_MARKETPLACE_LISTING_VISIBILITIES = [
  "public",
  "hidden",
] as const;

export type SupplierMarketplaceListingVisibility =
  (typeof SUPPLIER_MARKETPLACE_LISTING_VISIBILITIES)[number];

export const SUPPLIER_MARKETPLACE_COMPLIANCE_STATUSES = [
  "eligible",
  "blocked_rx",
  "blocked_secured",
  "blocked_controlled",
  "blocked_restricted",
  "blocked_missing_data",
  "manual_review_required",
] as const;

export type SupplierMarketplaceComplianceStatus =
  (typeof SUPPLIER_MARKETPLACE_COMPLIANCE_STATUSES)[number];

export interface SupplierMarketplaceListingRow {
  id: string;
  supplierTenantId: string;
  supplierCatalogItemId: string;
  title: string;
  description: string | null;
  publicPriceCents: number;
  currency: string;
  imagesJson: unknown | null;
  category: string;
  subcategory: string | null;
  status: SupplierMarketplaceListingStatus;
  visibility: SupplierMarketplaceListingVisibility;
  complianceStatus: SupplierMarketplaceComplianceStatus;
  publishedAt: string | null;
  unpublishedAt: string | null;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
  supplierSku?: string;
  catalogDisplayName?: string;
}
