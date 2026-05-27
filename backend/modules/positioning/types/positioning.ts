import type { VisibilityCampaignLabel } from "../../visibility/types/visibilityCampaign.ts";
import type { VisibilityCampaign } from "../../visibility/types/visibilityCampaign.ts";
import type { MarketplaceBoostProductFacts } from "../../visibility/services/marketplaceBoostEligibility.ts";

/** Supported discovery entity types for positioning (doctors: policy-only, not scored). */
export type PositioningEntityType = "pharmacy" | "supplier" | "marketplace_product";

export interface PositioningGeographyContext {
  countryCode?: string;
  regionCode?: string;
  postalCode?: string;
  /** Search anchor latitude for distance scoring. */
  lat?: number;
  lng?: number;
}

export interface PositioningSearchContext {
  query?: string;
  categoryIds?: string[];
  serviceTypes?: string[];
  geography?: PositioningGeographyContext;
  now?: Date;
  campaignsByEntityId?: Map<string, VisibilityCampaign[]>;
  platformCampaigns?: VisibilityCampaign[];
}

/** Optional signals — missing fields yield neutral partial scores. */
export interface PositioningEntitySignals {
  /** 0–1 text/category relevance for the current search. */
  relevance?: number;
  /** Distance in km from search anchor; lower is better. */
  distanceKm?: number;
  /** Max distance considered in-region (km). */
  maxDistanceKm?: number;
  isActive?: boolean;
  geographyMatch?: boolean;
  categoryMatch?: boolean;
  /** 0–1 availability (open now, in stock, can fulfil). */
  availability?: number;
  /** 0–1 profile/listing completeness. */
  profileCompleteness?: number;
  /** 0–1 fulfilment reliability (suppliers). */
  fulfilmentReliability?: number;
  /** 0–1 recent activity / engagement. */
  engagement?: number;
  /** Account or tenant age in days. */
  tenantAgeDays?: number;
  loyaltyPoints?: number;
  loyaltyLevel?: number;
  referralCount?: number;
  /** Subscription plan tier hint: basic | pro | max | enterprise | unknown */
  subscriptionTier?: string;
  /** Monthly plan price cents for capped tier inference. */
  subscriptionPriceCents?: number;
  expressDeliveryAvailable?: boolean;
  openNow?: boolean;
  marketplaceProductFacts?: MarketplaceBoostProductFacts;
}

export interface PositioningEntityInput {
  id: string;
  entityType: PositioningEntityType;
  name?: string;
  signals?: PositioningEntitySignals;
}

export interface PositioningScoreComponents {
  relevance: number;
  distance: number;
  availability: number;
  quality: number;
  engagement: number;
  loyalty: number;
  subscription: number;
  visibilityBoost: number;
}

export interface PositioningScoreExplanation {
  finalScore: number;
  baseScore: number;
  relevanceScore: number;
  distanceScore: number;
  availabilityScore: number;
  qualityScore: number;
  engagementScore: number;
  loyaltyScore: number;
  subscriptionScore: number;
  visibilityBoostScore: number;
  sponsoredLabel: VisibilityCampaignLabel | null;
  campaignId: string | null;
  eligible: boolean;
  components: PositioningScoreComponents;
  labels: string[];
  why: string[];
  explanation: string[];
}

export interface PositioningEligibilityResult {
  eligible: boolean;
  reasons: string[];
}
