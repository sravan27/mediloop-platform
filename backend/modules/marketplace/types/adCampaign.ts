export type AdCampaignType =
  | "featured_product"
  | "featured_category"
  | "search_boost"
  | "homepage_banner";

export type AdCampaignStatus =
  | "draft"
  | "active"
  | "paused"
  | "completed"
  | "expired";

export type AdPlacement =
  | "homepage"
  | "category"
  | "search"
  | "product_recommendation_slot";

export type SponsoredLabel = "Sponsored" | "Promoted";

export type AdCampaignProductResponse = {
  id: string;
  listingId: string;
  displayName: string;
  imageUrl: string | null;
  categoryLabel: string | null;
};

export type AdCampaignResponse = {
  id: string;
  sellerTenantId: string;
  name: string;
  campaignType: AdCampaignType;
  status: AdCampaignStatus;
  startAt: string;
  endAt: string;
  dailyBudgetAmount: number | null;
  totalBudgetAmount: number | null;
  bidAmount: number | null;
  currency: string;
  createdAt: string;
  updatedAt: string;
  products: AdCampaignProductResponse[];
  impressions?: number;
  clicks?: number;
  ctr?: number | null;
};

export type AdCampaignAnalyticsSummary = {
  activeCampaigns: number;
  totalImpressions: number;
  totalClicks: number;
  ctr: number | null;
  campaigns: Array<{
    id: string;
    name: string;
    status: AdCampaignStatus;
    impressions: number;
    clicks: number;
    ctr: number | null;
  }>;
};

export type PublicAdPlacementItem = {
  campaignId: string;
  listingId: string;
  campaignType: AdCampaignType;
  sponsoredLabel: SponsoredLabel;
  placement: AdPlacement;
  displayName: string;
  imageUrl: string | null;
  categoryLabel: string | null;
  priceLabel: string | null;
};
