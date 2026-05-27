import type {
  VisibilityCampaignLabel,
  VisibilityCampaignType,
  VisibilityOwnerType,
  VisibilityTargetEntityType,
} from "./visibilityCampaign.ts";

export type BoostBillingPeriod = "day" | "week" | "month" | "campaign";

export interface BoostProduct {
  id: string;
  key: string;
  name: string;
  description: string;
  ownerType: VisibilityOwnerType;
  targetEntityType: VisibilityTargetEntityType;
  campaignType: VisibilityCampaignType;
  visibilityTemplateKey: string;
  label: VisibilityCampaignLabel;
  priceCents: number;
  currency: string;
  billingPeriod: BoostBillingPeriod;
  durationDays: number | null;
  maxImpressions: number | null;
  maxClicks: number | null;
  boostWeight: number;
  isActive: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateBoostProductInput {
  name?: string;
  description?: string;
  priceCents?: number;
  isActive?: boolean;
  boostWeight?: number;
  maxImpressions?: number | null;
  maxClicks?: number | null;
  metadata?: Record<string, unknown>;
}

export interface BoostProductSeedDefinition {
  key: string;
  name: string;
  description: string;
  ownerType: VisibilityOwnerType;
  targetEntityType: VisibilityTargetEntityType;
  campaignType: VisibilityCampaignType;
  visibilityTemplateKey: string;
  label: VisibilityCampaignLabel;
  priceCents: number;
  billingPeriod: BoostBillingPeriod;
  durationDays: number | null;
  boostWeight?: number;
  metadata?: Record<string, unknown>;
}
