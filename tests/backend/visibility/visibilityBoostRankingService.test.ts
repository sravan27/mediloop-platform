import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  applyVisibilityBoosts,
  VISIBILITY_BOOST_MAX_MULTIPLIER,
} from "../../../backend/modules/visibility/services/visibilityBoostRankingService.ts";
import type { VisibilityCampaign } from "../../../backend/modules/visibility/types/visibilityCampaign.ts";
import { isMarketplaceProductBoostEligible } from "../../../backend/modules/visibility/services/marketplaceBoostEligibility.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function activeCampaign(
  overrides: Partial<VisibilityCampaign> & Pick<VisibilityCampaign, "id" | "targetEntityId">,
): VisibilityCampaign {
  const now = new Date();
  const base: VisibilityCampaign = {
    id: overrides.id,
    name: "Test",
    description: null,
    ownerTenantId: null,
    ownerUserId: null,
    ownerType: "platform",
    campaignType: "featured_marketplace_product",
    targetEntityType: "marketplace_product",
    targetEntityId: overrides.targetEntityId,
    geographyJson: null,
    categories: null,
    startAt: new Date(now.getTime() - 86400000).toISOString(),
    endAt: new Date(now.getTime() + 86400000 * 30).toISOString(),
    status: "active",
    label: "sponsored",
    boostWeight: 2.0,
    maxImpressions: null,
    maxClicks: null,
    budgetCents: null,
    currency: "EUR",
    metadata: {},
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  return { ...base, ...overrides };
}

Deno.test("boost cap respected at 1.15", testOpts, () => {
  const campaign = activeCampaign({
    id: "c1",
    targetEntityId: "p1",
    boostWeight: 5,
  });
  const [out] = applyVisibilityBoosts(
    [{ id: "p1", baseScore: 100, eligible: true }],
    { campaignsByEntityId: new Map([["p1", [campaign]]]) },
  );
  assertEquals(out.boostWeight, VISIBILITY_BOOST_MAX_MULTIPLIER);
  assertEquals(out.boostedScore, 100 * VISIBILITY_BOOST_MAX_MULTIPLIER);
});

Deno.test("sponsored label returned for active campaign", testOpts, () => {
  const campaign = activeCampaign({
    id: "c1",
    targetEntityId: "p1",
    label: "featured",
    boostWeight: 1.1,
  });
  const [out] = applyVisibilityBoosts(
    [{ id: "p1", baseScore: 50, eligible: true }],
    { campaignsByEntityId: new Map([["p1", [campaign]]]) },
  );
  assertEquals(out.sponsoredLabel, "featured");
  assertEquals(out.campaignId, "c1");
});

Deno.test("expired and paused campaigns ignored", testOpts, () => {
  const paused = activeCampaign({
    id: "c1",
    targetEntityId: "p1",
    status: "paused",
  });
  const expired = activeCampaign({
    id: "c2",
    targetEntityId: "p1",
    status: "active",
    endAt: new Date(Date.now() - 1000).toISOString(),
    startAt: new Date(Date.now() - 2000).toISOString(),
  });
  const [out] = applyVisibilityBoosts(
    [{ id: "p1", baseScore: 50, eligible: true }],
    {
      campaignsByEntityId: new Map([["p1", [paused, expired]]]),
    },
  );
  assertEquals(out.sponsoredLabel, null);
});

Deno.test("boost does not bypass geography filter", testOpts, () => {
  const campaign = activeCampaign({
    id: "c1",
    targetEntityId: "p1",
    geographyJson: { countryCode: "FR" },
  });
  const [out] = applyVisibilityBoosts(
    [{ id: "p1", baseScore: 50, eligible: true, geographyMatch: true }],
    {
      geography: { countryCode: "BE" },
      campaignsByEntityId: new Map([["p1", [campaign]]]),
    },
  );
  assertEquals(out.sponsoredLabel, null);
});

Deno.test("ineligible marketplace products never boosted", testOpts, () => {
  assertEquals(
    isMarketplaceProductBoostEligible({
      prescriptionRequired: true,
      complianceStatus: "eligible",
      listingStatus: "published",
    }),
    false,
  );
  const [out] = applyVisibilityBoosts(
    [{
      id: "rx1",
      baseScore: 100,
      eligible: true,
      marketplaceProductFacts: {
        prescriptionRequired: true,
        complianceStatus: "eligible",
        listingStatus: "published",
      },
    }],
    {
      campaignsByEntityId: new Map([
        ["rx1", [activeCampaign({ id: "c1", targetEntityId: "rx1" })]],
      ]),
    },
  );
  assertEquals(out.sponsoredLabel, null);
  assertEquals(out.boostedScore, 100);
});

Deno.test("boost only applies within base result set", testOpts, () => {
  const results = applyVisibilityBoosts(
    [{ id: "only", baseScore: 10, eligible: true }],
    {
      campaignsByEntityId: new Map([
        ["other", [activeCampaign({ id: "c1", targetEntityId: "other" })]],
      ]),
    },
  );
  assertEquals(results.length, 1);
  assertEquals(results[0].sponsoredLabel, null);
});

Deno.test("Rx secured controlled marketplace facts block boost", testOpts, () => {
  for (const facts of [
    { securedPrescriptionRequired: true, complianceStatus: "eligible" },
    { controlledSubstanceFlag: true, complianceStatus: "eligible" },
    { complianceStatus: "blocked", listingStatus: "published" },
    { listingStatus: "rejected", complianceStatus: "eligible" },
  ]) {
    assertEquals(isMarketplaceProductBoostEligible(facts), false);
  }
});
