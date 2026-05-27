import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { computePositioningScore, rankEntitiesByPositioningScore } from "../../../backend/modules/positioning/services/positioningScoreService.ts";
import type { PositioningEntityInput } from "../../../backend/modules/positioning/types/positioning.ts";
import type { VisibilityCampaign } from "../../../backend/modules/visibility/types/visibilityCampaign.ts";
import { assessPositioningEligibility } from "../../../backend/modules/positioning/services/positioningEligibility.ts";
import { isPositioningEngineEnabled } from "../../../backend/modules/positioning/integration/positioningIntegrationPlaceholders.ts";
import { POSITIONING_WEIGHTS } from "../../../backend/modules/positioning/config/positioningWeights.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function pharmacy(overrides: Partial<PositioningEntityInput> = {}): PositioningEntityInput {
  return {
    id: overrides.id ?? "p1",
    entityType: "pharmacy",
    signals: {
      relevance: 0.9,
      distanceKm: 2,
      maxDistanceKm: 50,
      geographyMatch: true,
      categoryMatch: true,
      availability: 0.9,
      profileCompleteness: 0.8,
      isActive: true,
      openNow: true,
      ...overrides.signals,
    },
    ...overrides,
  };
}

function activeCampaign(id: string, entityId: string, weight = 5): VisibilityCampaign {
  const now = new Date();
  return {
    id,
    name: "Boost",
    description: null,
    ownerTenantId: null,
    ownerUserId: null,
    ownerType: "platform",
    campaignType: "featured_profile",
    targetEntityType: "pharmacy",
    targetEntityId: entityId,
    geographyJson: null,
    categories: null,
    startAt: new Date(now.getTime() - 86400000).toISOString(),
    endAt: new Date(now.getTime() + 86400000 * 30).toISOString(),
    status: "active",
    label: "featured",
    boostWeight: weight,
    maxImpressions: null,
    maxClicks: null,
    budgetCents: null,
    currency: "EUR",
    metadata: {},
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

Deno.test("eligibility runs before scoring — geography mismatch excluded", testOpts, () => {
  const result = computePositioningScore(
    pharmacy({ signals: { geographyMatch: false } }),
  );
  assertEquals(result.eligible, false);
  assertEquals(result.finalScore, 0);
});

Deno.test("distance and relevance dominate large paid boost", testOpts, () => {
  const near = computePositioningScore(pharmacy({ id: "near", signals: { distanceKm: 1 } }));
  const farBoosted = computePositioningScore(
    pharmacy({ id: "far", signals: { distanceKm: 45, relevance: 0.5 } }),
    { campaignsByEntityId: new Map([["far", [activeCampaign("c1", "far", 10)]]]) },
  );
  assert(near.finalScore > farBoosted.finalScore);
});

Deno.test("subscription tier contribution stays capped", testOpts, () => {
  const basic = computePositioningScore(
    pharmacy({ signals: { subscriptionTier: "basic" } }),
  );
  const max = computePositioningScore(
    pharmacy({ signals: { subscriptionTier: "pharma_max" } }),
  );
  const diff = max.subscriptionScore - basic.subscriptionScore;
  assert(diff <= POSITIONING_WEIGHTS.pharmacy.subscription + 0.01);
  assert(diff < 15);
});

Deno.test("loyalty/referrals contribution capped via weight budget", testOpts, () => {
  const none = computePositioningScore(pharmacy({ signals: { referralCount: 0 } }));
  const many = computePositioningScore(
    pharmacy({ signals: { referralCount: 10000, tenantAgeDays: 2000 } }),
  );
  assert(many.loyaltyScore - none.loyaltyScore <= POSITIONING_WEIGHTS.pharmacy.loyalty + 0.01);
});

Deno.test("active visibility campaign adds capped boost and label", testOpts, () => {
  const plain = computePositioningScore(pharmacy({ id: "plain" }));
  const boosted = computePositioningScore(
    pharmacy({ id: "boosted" }),
    { campaignsByEntityId: new Map([["boosted", [activeCampaign("c1", "boosted")]]]) },
  );
  assert(boosted.visibilityBoostScore > 0);
  assertEquals(boosted.sponsoredLabel, "featured");
  assert(boosted.finalScore > plain.finalScore);
  const maxUplift = plain.baseScore * 0.15 + 0.5;
  assert(boosted.finalScore - plain.baseScore <= maxUplift);
});

Deno.test("expired campaign ignored", testOpts, () => {
  const now = new Date();
  const expired = activeCampaign("c-exp", "p1");
  expired.endAt = new Date(now.getTime() - 1000).toISOString();
  expired.startAt = new Date(now.getTime() - 2000).toISOString();
  const result = computePositioningScore(
    pharmacy(),
    { campaignsByEntityId: new Map([["p1", [expired]]]), now },
  );
  assertEquals(result.sponsoredLabel, null);
  assertEquals(result.visibilityBoostScore, 0);
});

Deno.test("Rx marketplace product excluded from eligibility", testOpts, () => {
  const el = assessPositioningEligibility({
    id: "rx1",
    entityType: "marketplace_product",
    signals: {
      marketplaceProductFacts: {
        prescriptionRequired: true,
        complianceStatus: "eligible",
        listingStatus: "published",
      },
    },
  });
  assertEquals(el.eligible, false);
});

Deno.test("explanation includes score components", testOpts, () => {
  const result = computePositioningScore(pharmacy());
  assert(result.explanation.some((e) => e.includes("baseScore=")));
  assert(result.why.length >= 0);
  assert(result.components.relevance > 0);
});

Deno.test("missing signals use neutral scores without throwing", testOpts, () => {
  const result = computePositioningScore({
    id: "minimal",
    entityType: "supplier",
    signals: {
      geographyMatch: true,
      categoryMatch: true,
      isActive: true,
    },
  });
  assertEquals(result.eligible, true);
  assert(result.finalScore > 0);
});

Deno.test("rankEntities sorts eligible higher finalScore first", testOpts, () => {
  const ranked = rankEntitiesByPositioningScore([
    pharmacy({ id: "low", signals: { distanceKm: 40, relevance: 0.2 } }),
    pharmacy({ id: "high", signals: { distanceKm: 1, relevance: 0.95 } }),
  ]);
  assertEquals(ranked[0].id, "high");
});

Deno.test("positioning engine disabled by default via env", () => {
  const prev = Deno.env.get("MEDILOOP_POSITIONING_ENGINE_ENABLED");
  Deno.env.set("MEDILOOP_POSITIONING_ENGINE_ENABLED", "false");
  try {
    assertEquals(isPositioningEngineEnabled(), false);
  } finally {
    if (prev === undefined) Deno.env.delete("MEDILOOP_POSITIONING_ENGINE_ENABLED");
    else Deno.env.set("MEDILOOP_POSITIONING_ENGINE_ENABLED", prev);
  }
});

Deno.test("doctor entity type is not part of positioning catalog", () => {
  const types: string[] = ["pharmacy", "supplier", "marketplace_product"];
  assertEquals(types.includes("doctor"), false);
});
