export type VisibilityOwnerType = "pharmacy" | "supplier" | "platform";

export type VisibilityCampaignType =
  | "featured_profile"
  | "sponsored_product"
  | "seasonal_campaign"
  | "marketplace_featured_seller"
  | "category_placement"
  | "express_delivery_highlight"
  | "service_highlight"
  | "featured_supplier"
  | "sponsored_supplier_product"
  | "sponsored_marketplace_product"
  | "featured_marketplace_product"
  | "category_featured_product";

export type VisibilityTargetEntityType =
  | "pharmacy"
  | "supplier"
  | "marketplace_product"
  | "public_product"
  | "pharmacy_service"
  | "supplier_product";

export type VisibilityCampaignStatus =
  | "draft"
  | "active"
  | "paused"
  | "expired"
  | "rejected";

export type VisibilityCampaignLabel = "sponsored" | "featured" | "promoted";

export type VisibilityCampaignEventType = "impression" | "click" | "conversion";

export interface VisibilityCampaign {
  id: string;
  name: string;
  description: string | null;
  ownerTenantId: string | null;
  ownerUserId: string | null;
  ownerType: VisibilityOwnerType;
  campaignType: VisibilityCampaignType;
  targetEntityType: VisibilityTargetEntityType;
  targetEntityId: string | null;
  geographyJson: Record<string, unknown> | null;
  categories: string[] | null;
  startAt: string;
  endAt: string;
  status: VisibilityCampaignStatus;
  label: VisibilityCampaignLabel;
  boostWeight: number;
  maxImpressions: number | null;
  maxClicks: number | null;
  budgetCents: number | null;
  currency: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface CreateVisibilityCampaignInput {
  name: string;
  description?: string | null;
  ownerTenantId?: string | null;
  ownerUserId?: string | null;
  ownerType: VisibilityOwnerType;
  campaignType: VisibilityCampaignType;
  targetEntityType: VisibilityTargetEntityType;
  targetEntityId?: string | null;
  geographyJson?: Record<string, unknown> | null;
  categories?: string[] | null;
  startAt: string;
  endAt: string;
  status?: VisibilityCampaignStatus;
  label: VisibilityCampaignLabel;
  boostWeight?: number;
  maxImpressions?: number | null;
  maxClicks?: number | null;
  budgetCents?: number | null;
  currency?: string;
  metadata?: Record<string, unknown>;
}

export interface UpdateVisibilityCampaignInput {
  name?: string;
  description?: string | null;
  startAt?: string;
  endAt?: string;
  status?: VisibilityCampaignStatus;
  label?: VisibilityCampaignLabel;
  boostWeight?: number;
  maxImpressions?: number | null;
  maxClicks?: number | null;
  budgetCents?: number | null;
  geographyJson?: Record<string, unknown> | null;
  categories?: string[] | null;
  metadata?: Record<string, unknown>;
}
