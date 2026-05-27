import type { VisibilityCampaign, VisibilityCampaignLabel } from "../types/visibilityCampaign.ts";
import { isMarketplaceProductBoostEligible } from "./marketplaceBoostEligibility.ts";

/** Maximum ranking uplift from paid/featured boosts (15%). */
export const VISIBILITY_BOOST_MAX_MULTIPLIER = 1.15;

export interface BoostableSearchResult {
  id: string;
  /** Base relevance score from search (higher = more relevant). */
  baseScore: number;
  entityType?: string;
  /** When false, item must not receive boosts (filtered upstream). */
  eligible?: boolean;
  geographyMatch?: boolean;
  categoryMatch?: boolean;
  availabilityOk?: boolean;
  complianceOk?: boolean;
  marketplaceProductFacts?: Parameters<typeof isMarketplaceProductBoostEligible>[0];
}

export interface VisibilityBoostContext {
  now?: Date;
  /** ISO country/region codes or structured geo filter from the search request. */
  geography?: { countryCode?: string; regionCode?: string; postalCode?: string };
  /** Active campaigns keyed by target entity id (pre-loaded). */
  campaignsByEntityId?: Map<string, VisibilityCampaign[]>;
  /** Platform-wide campaigns that apply to entity type without specific id. */
  platformCampaigns?: VisibilityCampaign[];
}

export interface VisibilityBoostMetadata {
  sponsoredLabel: VisibilityCampaignLabel | null;
  boostWeight: number | null;
  campaignId: string | null;
  boostedScore: number;
}

export type BoostedSearchResult = BoostableSearchResult & VisibilityBoostMetadata;

function campaignAppliesGeography(
  campaign: VisibilityCampaign,
  geography?: VisibilityBoostContext["geography"],
): boolean {
  if (!campaign.geographyJson || !geography) return true;
  const geo = campaign.geographyJson;
  if (geo.countryCode && geography.countryCode &&
    String(geo.countryCode).toUpperCase() !== geography.countryCode.toUpperCase()) {
    return false;
  }
  if (geo.regionCode && geography.regionCode &&
    String(geo.regionCode).toUpperCase() !== geography.regionCode.toUpperCase()) {
    return false;
  }
  return true;
}

function isCampaignEffective(
  campaign: VisibilityCampaign,
  now: Date,
): boolean {
  if (campaign.status !== "active") return false;
  const start = new Date(campaign.startAt).getTime();
  const end = new Date(campaign.endAt).getTime();
  const t = now.getTime();
  return t >= start && t < end;
}

function resultPassesHardGuards(result: BoostableSearchResult): boolean {
  if (result.eligible === false) return false;
  if (result.geographyMatch === false) return false;
  if (result.categoryMatch === false) return false;
  if (result.availabilityOk === false) return false;
  if (result.complianceOk === false) return false;
  if (result.marketplaceProductFacts &&
    !isMarketplaceProductBoostEligible(result.marketplaceProductFacts)) {
    return false;
  }
  return true;
}

function effectiveBoostMultiplier(rawWeight: number): number {
  const capped = Math.min(Math.max(rawWeight, 1), VISIBILITY_BOOST_MAX_MULTIPLIER);
  return capped;
}

function pickBestCampaign(
  result: BoostableSearchResult,
  context: VisibilityBoostContext,
  now: Date,
): VisibilityCampaign | null {
  const candidates: VisibilityCampaign[] = [];
  const byId = context.campaignsByEntityId?.get(result.id) ?? [];
  candidates.push(...byId);
  if (context.platformCampaigns?.length) {
    for (const c of context.platformCampaigns) {
      if (!c.targetEntityId || c.targetEntityId === result.id) {
        candidates.push(c);
      }
    }
  }
  let best: VisibilityCampaign | null = null;
  let bestWeight = 0;
  for (const c of candidates) {
    if (!isCampaignEffective(c, now)) continue;
    if (!campaignAppliesGeography(c, context.geography)) continue;
    const w = Number(c.boostWeight);
    if (w > bestWeight) {
      bestWeight = w;
      best = c;
    }
  }
  return best;
}

/**
 * Applies visibility boosts only within an already eligible result set.
 * Never injects new results; never bypasses compliance/geo/availability guards.
 */
export function applyVisibilityBoosts<T extends BoostableSearchResult>(
  baseResults: T[],
  context: VisibilityBoostContext = {},
): Array<T & VisibilityBoostMetadata> {
  const now = context.now ?? new Date();
  const boosted: Array<T & VisibilityBoostMetadata> = [];

  for (const result of baseResults) {
    const baseScore = Number.isFinite(result.baseScore) ? result.baseScore : 0;
    if (!resultPassesHardGuards(result)) {
      boosted.push({
        ...result,
        sponsoredLabel: null,
        boostWeight: null,
        campaignId: null,
        boostedScore: baseScore,
      });
      continue;
    }

    const campaign = pickBestCampaign(result, context, now);
    if (!campaign) {
      boosted.push({
        ...result,
        sponsoredLabel: null,
        boostWeight: null,
        campaignId: null,
        boostedScore: baseScore,
      });
      continue;
    }

    const multiplier = effectiveBoostMultiplier(Number(campaign.boostWeight));
    boosted.push({
      ...result,
      sponsoredLabel: campaign.label,
      boostWeight: multiplier,
      campaignId: campaign.id,
      boostedScore: baseScore * multiplier,
    });
  }

  boosted.sort((a, b) => {
    const diff = b.boostedScore - a.boostedScore;
    if (diff !== 0) return diff;
    return b.baseScore - a.baseScore;
  });

  return boosted;
}
