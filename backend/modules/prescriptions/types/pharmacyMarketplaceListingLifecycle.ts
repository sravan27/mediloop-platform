export type MarketplaceListingStatus =
  | "draft"
  | "pending_review"
  | "published"
  | "unpublished"
  | "rejected";

export type MarketplaceListingVisibility = "public" | "hidden";

export type MarketplaceListingComplianceStatus =
  | "eligible"
  | "blocked_rx"
  | "blocked_secured"
  | "blocked_controlled"
  | "blocked_missing_data"
  | "manual_review_required";

export interface PharmacyMarketplaceListingRow {
  id: string;
  pharmacyTenantId: string;
  stockItemId: string;
  medicationCatalogId: string | null;
  regulatoryType: string;
  publicTitle: string;
  publicSubtitle: string | null;
  publicDescription: string | null;
  publicPrice: string | null;
  currency: string;
  imageUrl: string | null;
  categoryLabel: string | null;
  status: MarketplaceListingStatus;
  visibility: MarketplaceListingVisibility;
  complianceStatus: MarketplaceListingComplianceStatus;
  isPubliclyVisible: boolean;
  publishedAt: string | null;
  unpublishedAt: string | null;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
  medicationName?: string;
  quantityAvailable?: number;
}
