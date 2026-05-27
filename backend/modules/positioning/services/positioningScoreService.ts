import {
  POSITIONING_WEIGHTS,
  SUPPLIER_FULFILMENT_WEIGHT,
} from "../config/positioningWeights.ts";
import type {
  PositioningEntityInput,
  PositioningScoreExplanation,
  PositioningSearchContext,
} from "../types/positioning.ts";
import { assessPositioningEligibility } from "./positioningEligibility.ts";
import {
  availabilitySignal,
  buildWhyLabels,
  distanceSignal,
  loyaltySignal,
  normalizeSignal,
  subscriptionTierScore,
} from "./positioningScoreComponents.ts";
import {
  applyVisibilityBoosts,
  VISIBILITY_BOOST_MAX_MULTIPLIER,
} from "../../visibility/services/visibilityBoostRankingService.ts";
import type { VisibilityCampaignLabel } from "../../visibility/types/visibilityCampaign.ts";

function weighted(scale: number, weight: number): number {
  return scale * weight;
}

export function computePositioningScore(
  entity: PositioningEntityInput,
  context: PositioningSearchContext = {},
): PositioningScoreExplanation {
  const eligibility = assessPositioningEligibility(entity, context);
  const weights = POSITIONING_WEIGHTS[entity.entityType];
  const s = entity.signals ?? {};

  if (!eligibility.eligible) {
    return {
      finalScore: 0,
      baseScore: 0,
      relevanceScore: 0,
      distanceScore: 0,
      availabilityScore: 0,
      qualityScore: 0,
      engagementScore: 0,
      loyaltyScore: 0,
      subscriptionScore: 0,
      visibilityBoostScore: 0,
      sponsoredLabel: null,
      campaignId: null,
      eligible: false,
      components: {
        relevance: 0,
        distance: 0,
        availability: 0,
        quality: 0,
        engagement: 0,
        loyalty: 0,
        subscription: 0,
        visibilityBoost: 0,
      },
      labels: [],
      why: eligibility.reasons,
      explanation: eligibility.reasons,
    };
  }

  const relevanceScore = weighted(
    normalizeSignal(s.relevance),
    weights.relevance,
  );

  const distanceWeight = entity.entityType === "supplier"
    ? 0
    : weights.distance;
  const distanceScore = weighted(
    distanceSignal(s.distanceKm, s.maxDistanceKm ?? 50),
    distanceWeight,
  );

  let availabilityWeight = weights.availability;
  if (entity.entityType === "supplier") {
    availabilityWeight = weights.availability + SUPPLIER_FULFILMENT_WEIGHT;
  }
  const availabilityScore = weighted(
    availabilitySignal(s, entity.entityType),
    availabilityWeight,
  );

  const qualityScore = weighted(
    normalizeSignal(s.profileCompleteness),
    weights.quality,
  );

  const engagementScore = weighted(
    normalizeSignal(s.engagement),
    weights.engagement,
  );

  const loyaltyScore = weighted(
    loyaltySignal(s),
    weights.loyalty,
  );

  const subTier = subscriptionTierScore(s);
  const subscriptionScore = weighted(subTier / 5, weights.subscription);

  const baseScore =
    relevanceScore +
    distanceScore +
    availabilityScore +
    qualityScore +
    engagementScore +
    loyaltyScore +
    subscriptionScore;

  const boostInput = [{
    id: entity.id,
    baseScore,
    eligible: true,
    geographyMatch: s.geographyMatch !== false,
    categoryMatch: s.categoryMatch !== false,
    availabilityOk: s.availability !== 0,
    complianceOk: true,
    marketplaceProductFacts: s.marketplaceProductFacts,
    entityType: entity.entityType,
  }];

  const [boosted] = applyVisibilityBoosts(boostInput, {
    now: context.now,
    geography: context.geography,
    campaignsByEntityId: context.campaignsByEntityId,
    platformCampaigns: context.platformCampaigns,
  });

  const multiplier = boosted.boostWeight ?? 1;
  const visibilityBoostScore = Math.max(0, boosted.boostedScore - baseScore);
  const finalScore = boosted.boostedScore;

  const sponsoredLabel = boosted.sponsoredLabel as VisibilityCampaignLabel | null;
  const labels: string[] = [];
  if (sponsoredLabel === "sponsored") labels.push("Sponsored");
  if (sponsoredLabel === "featured") labels.push("Featured");
  if (sponsoredLabel === "promoted") labels.push("Promoted");

  const components = {
    relevance: Math.round(relevanceScore * 10) / 10,
    distance: Math.round(distanceScore * 10) / 10,
    availability: Math.round(availabilityScore * 10) / 10,
    quality: Math.round(qualityScore * 10) / 10,
    engagement: Math.round(engagementScore * 10) / 10,
    loyalty: Math.round(loyaltyScore * 10) / 10,
    subscription: Math.round(subscriptionScore * 10) / 10,
    visibilityBoost: Math.round(visibilityBoostScore * 10) / 10,
  };

  const why = buildWhyLabels(
    {
      distance: distanceScore,
      availability: availabilityScore,
      relevance: relevanceScore,
      subscription: subscriptionScore,
      visibilityBoost: visibilityBoostScore,
    },
    s,
    sponsoredLabel,
  );

  const explanation = [
    `baseScore=${Math.round(baseScore * 10) / 10}`,
    `finalScore=${Math.round(finalScore * 10) / 10}`,
    `boostMultiplier=${multiplier}`,
    `maxBoostMultiplier=${VISIBILITY_BOOST_MAX_MULTIPLIER}`,
    ...why,
  ];

  return {
    finalScore: Math.round(finalScore * 100) / 100,
    baseScore: Math.round(baseScore * 100) / 100,
    relevanceScore: Math.round(relevanceScore * 100) / 100,
    distanceScore: Math.round(distanceScore * 100) / 100,
    availabilityScore: Math.round(availabilityScore * 100) / 100,
    qualityScore: Math.round(qualityScore * 100) / 100,
    engagementScore: Math.round(engagementScore * 100) / 100,
    loyaltyScore: Math.round(loyaltyScore * 100) / 100,
    subscriptionScore: Math.round(subscriptionScore * 100) / 100,
    visibilityBoostScore: Math.round(visibilityBoostScore * 100) / 100,
    sponsoredLabel,
    campaignId: boosted.campaignId,
    eligible: true,
    components,
    labels,
    why,
    explanation,
  };
}

export function rankEntitiesByPositioningScore(
  entities: PositioningEntityInput[],
  context: PositioningSearchContext = {},
): Array<PositioningEntityInput & { positioning: PositioningScoreExplanation }> {
  const scored = entities.map((entity) => ({
    ...entity,
    positioning: computePositioningScore(entity, context),
  }));

  scored.sort((a, b) => {
    if (a.positioning.eligible !== b.positioning.eligible) {
      return a.positioning.eligible ? -1 : 1;
    }
    const diff = b.positioning.finalScore - a.positioning.finalScore;
    if (diff !== 0) return diff;
    return b.positioning.baseScore - a.positioning.baseScore;
  });

  return scored;
}
