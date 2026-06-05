import type { AdCampaignType } from "../types/adCampaign.ts";

/** Flat monthly campaign fees (cents, EUR) — v1, no bidding. */
export const AD_CAMPAIGN_MONTHLY_FEE_CENTS: Record<AdCampaignType, number> = {
  featured_product: 4900,
  featured_category: 7900,
  search_boost: 4900,
  homepage_banner: 19900,
};

export function flatMonthlyFeeForType(type: AdCampaignType): number {
  return AD_CAMPAIGN_MONTHLY_FEE_CENTS[type];
}
