import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { processSupplierFinderPositioning } from "../../../backend/modules/positioning/services/supplierFinderPositioningService.ts";
import type { SupplierFinderInputItem } from "../../../backend/modules/positioning/types/supplierFinderPositioning.ts";
import type { VisibilityCampaign } from "../../../backend/modules/visibility/types/visibilityCampaign.ts";
import { VISIBILITY_BOOST_MAX_MULTIPLIER } from "../../../backend/modules/visibility/services/visibilityBoostRankingService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function item(
  id: string,
  overrides: Partial<SupplierFinderInputItem> = {},
): SupplierFinderInputItem {
  return {
    id,
    companyName: `Supplier ${id}`,
    categories: ["otc"],
    country: "LU",
    isActive: true,
    hasActiveCatalog: true,
    marketplaceParticipation: true,
    otcCatalogAvailable: true,
    ...overrides,
  };
}

function withEnv(
  vars: Record<string, string>,
  fn: () => Promise<void>,
): Promise<void> {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = Deno.env.get(k);
    Deno.env.set(k, v);
  }
  return fn().finally(() => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  });
}

function supplierCampaign(
  id: string,
  entityId: string,
  weight = 1.12,
): VisibilityCampaign {
  const now = new Date();
  return {
    id,
    name: "Featured supplier",
    description: null,
    ownerTenantId: entityId,
    ownerUserId: null,
    ownerType: "supplier",
    campaignType: "featured_supplier",
    targetEntityType: "supplier",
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

Deno.test("default flags — legacy order unchanged, no positioning metadata", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE: "false",
      MEDILOOP_SUPPLIER_POSITIONING_APPLY: "false",
    },
    async () => {
      const suppliers = [
        item("b", { companyName: "Bravo Wholesale" }),
        item("a", { companyName: "Alpha Wholesale" }),
      ];
      const result = await processSupplierFinderPositioning({ suppliers });
      assertEquals(result.sortMode, "legacy");
      assertEquals(result.suppliers.map((s) => s.id), ["a", "b"]);
      assertEquals(result.suppliers[0].positioning, null);
    },
  );
});

Deno.test("shadow mode — visible order unchanged, positioning metadata present", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_SUPPLIER_POSITIONING_APPLY: "false",
    },
    async () => {
      const suppliers = [
        item("z", { companyName: "Zulu Supply" }),
        item("a", { companyName: "Alpha Supply" }),
      ];
      const result = await processSupplierFinderPositioning(
        { suppliers },
        { allowDebug: true },
      );
      assertEquals(result.sortMode, "legacy");
      assertEquals(result.shadowMode, true);
      assertEquals(result.suppliers.map((s) => s.id), ["a", "z"]);
      assert(result.suppliers[0].positioning != null);
      assert(result.positioningDebug != null);
    },
  );
});

Deno.test("apply mode — suppliers reorder by positioning score", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_SUPPLIER_POSITIONING_APPLY: "true",
    },
    async () => {
      const suppliers = [
        item("low", { companyName: "Obscure", categories: ["devices"] }),
        item("high", {
          companyName: "Central OTC",
          categories: ["otc", "parapharmacy"],
        }),
      ];
      const result = await processSupplierFinderPositioning({
        suppliers,
        searchQuery: "otc central",
        categoryFilter: ["otc"],
      });
      assertEquals(result.sortMode, "positioning");
      assertEquals(result.applyMode, true);
      assertEquals(result.suppliers[0].id, "high");
    },
  );
});

Deno.test("inactive supplier yields zero positioning score", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_SUPPLIER_POSITIONING_APPLY: "false",
    },
    async () => {
      const result = await processSupplierFinderPositioning({
        suppliers: [item("inactive", { isActive: false })],
      });
      assertEquals(result.suppliers[0].positioning?.positioningScore, 0);
      assertEquals(result.suppliers[0].positioning?.sponsoredLabel, null);
    },
  );
});

Deno.test("sponsored label from active featured_supplier campaign", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_SUPPLIER_POSITIONING_APPLY: "false",
    },
    async () => {
      const { computePositioningScore } = await import(
        "../../../backend/modules/positioning/services/positioningScoreService.ts"
      );
      const scored = computePositioningScore(
        {
          id: "boosted",
          entityType: "supplier",
          signals: {
            relevance: 0.9,
            geographyMatch: true,
            categoryMatch: true,
            availability: 0.9,
            isActive: true,
          },
        },
        {
          campaignsByEntityId: new Map([
            ["boosted", [supplierCampaign("c1", "boosted", 1.12)]],
          ]),
        },
      );
      assertEquals(scored.sponsoredLabel, "featured");
      assert(scored.labels.includes("Featured"));
    },
  );
});

Deno.test("inactive campaign dates ignored — no sponsored label", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_SUPPLIER_POSITIONING_APPLY: "false",
    },
    async () => {
      const { computePositioningScore } = await import(
        "../../../backend/modules/positioning/services/positioningScoreService.ts"
      );
      const expired = supplierCampaign("exp", "s1", 1.15);
      expired.endAt = new Date(Date.now() - 86400000).toISOString();
      expired.startAt = new Date(Date.now() - 86400000 * 10).toISOString();
      const scored = computePositioningScore(
        {
          id: "s1",
          entityType: "supplier",
          signals: {
            relevance: 0.9,
            geographyMatch: true,
            categoryMatch: true,
            availability: 0.9,
            isActive: true,
          },
        },
        { campaignsByEntityId: new Map([["s1", [expired]]]) },
      );
      assertEquals(scored.sponsoredLabel, null);
    },
  );
});

Deno.test("boost cap respected — multiplier never exceeds 1.15", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_SUPPLIER_POSITIONING_APPLY: "false",
    },
    async () => {
      const { computePositioningScore } = await import(
        "../../../backend/modules/positioning/services/positioningScoreService.ts"
      );
      const base = computePositioningScore(
        {
          id: "s1",
          entityType: "supplier",
          signals: {
            relevance: 1,
            geographyMatch: true,
            categoryMatch: true,
            availability: 1,
            isActive: true,
          },
        },
        {
          campaignsByEntityId: new Map([
            ["s1", [supplierCampaign("c-max", "s1", 99)]],
          ]),
        },
      );
      assert(base.baseScore > 0);
      assert(base.finalScore <= base.baseScore * VISIBILITY_BOOST_MAX_MULTIPLIER + 0.01);
    },
  );
});

Deno.test("category relevance beats weak paid boost on supplier entity", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_SUPPLIER_POSITIONING_APPLY: "true",
    },
    async () => {
      const { computePositioningScore } = await import(
        "../../../backend/modules/positioning/services/positioningScoreService.ts"
      );
      const relevant = computePositioningScore(
        {
          id: "rel",
          entityType: "supplier",
          signals: {
            relevance: 1,
            categoryMatch: true,
            geographyMatch: true,
            availability: 0.95,
            isActive: true,
          },
        },
      );
      const boostedWeak = computePositioningScore(
        {
          id: "boost",
          entityType: "supplier",
          signals: {
            relevance: 0.4,
            categoryMatch: false,
            geographyMatch: true,
            availability: 0.5,
            isActive: true,
          },
        },
        {
          campaignsByEntityId: new Map([
            ["boost", [supplierCampaign("c2", "boost", 1.05)]],
          ]),
        },
      );
      assert(relevant.finalScore > boostedWeak.finalScore);
    },
  );
});
