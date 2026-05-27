import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { processPharmacyFinderPositioning } from "../../../backend/modules/positioning/services/pharmacyFinderPositioningService.ts";
import type { PharmacyFinderInputItem } from "../../../backend/modules/positioning/types/pharmacyFinderPositioning.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function item(
  id: string,
  overrides: Partial<PharmacyFinderInputItem> = {},
): PharmacyFinderInputItem {
  return {
    id,
    name: `Pharmacy ${id}`,
    source: "database",
    tenantId: id,
    distanceKm: 5,
    isActive: true,
    hasPhone: true,
    hasHours: true,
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

Deno.test("default flags — legacy order unchanged, no positioning metadata", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_POSITIONING_SHADOW_MODE: "false",
      MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH: "false",
    },
    async () => {
      const pharmacies = [
        item("b", { name: "Bravo", distanceKm: 2 }),
        item("a", { name: "Alpha", distanceKm: 1 }),
      ];
      const result = await processPharmacyFinderPositioning({ pharmacies });
      assertEquals(result.sortMode, "legacy");
      assertEquals(result.pharmacies.map((p) => p.id), ["a", "b"]);
      assertEquals(result.pharmacies[0].positioning, null);
    },
  );
});

Deno.test("shadow mode — visible order unchanged, positioning metadata present", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH: "false",
    },
    async () => {
      const pharmacies = [
        item("far", { distanceKm: 30, name: "Far Pharmacy" }),
        item("near", { distanceKm: 1, name: "Near Pharmacy" }),
      ];
      const result = await processPharmacyFinderPositioning(
        { pharmacies },
        { allowDebug: true },
      );
      assertEquals(result.sortMode, "legacy");
      assertEquals(result.shadowMode, true);
      assertEquals(result.pharmacies.map((p) => p.id), ["near", "far"]);
      assert(result.pharmacies[0].positioning != null);
      assert(result.positioningDebug != null);
      assert(
        result.positioningDebug!.some((d) => d.proposedRank !== d.currentRank) ||
          result.pharmacies[0].positioning!.positioningScore > 0,
      );
    },
  );
});

Deno.test("apply mode — registered pharmacies reorder by positioning score", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH: "true",
    },
    async () => {
      const pharmacies = [
        item("low", { distanceKm: 40, name: "Low relevance", address: "zzz" }),
        item("high", {
          distanceKm: 2,
          name: "Central Pharmacy",
          address: "central match",
        }),
      ];
      const result = await processPharmacyFinderPositioning({
        pharmacies,
        searchQuery: "central",
      });
      assertEquals(result.sortMode, "positioning");
      assertEquals(result.applyMode, true);
      assertEquals(result.pharmacies[0].id, "high");
    },
  );
});

Deno.test("inactive pharmacy excluded from eligible scoring", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH: "false",
    },
    async () => {
      const result = await processPharmacyFinderPositioning({
        pharmacies: [item("inactive", { isActive: false })],
      });
      assertEquals(result.pharmacies[0].positioning?.positioningScore, 0);
      assertEquals(result.pharmacies[0].positioning?.sponsoredLabel, null);
    },
  );
});

Deno.test("geography mismatch yields ineligible score", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH: "false",
    },
    async () => {
      const result = await processPharmacyFinderPositioning({
        pharmacies: [item("far", { distanceKm: 200 })],
        maxDistanceKm: 50,
      });
      assertEquals(result.pharmacies[0].positioning?.positioningScore, 0);
    },
  );
});

Deno.test("overpass rows remain after registered block in apply mode", testOpts, async () => {
  await withEnv(
    {
      MEDILOOP_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_POSITIONING_APPLY_PHARMACY_SEARCH: "true",
    },
    async () => {
      const pharmacies = [
        { ...item("reg", { distanceKm: 5 }), source: "database" as const },
        {
          id: "osm-1",
          name: "OSM Pharmacy",
          source: "overpass" as const,
          distanceKm: 1,
          isActive: true,
        },
      ];
      const result = await processPharmacyFinderPositioning({ pharmacies });
      assertEquals(result.pharmacies[result.pharmacies.length - 1].source, "overpass");
    },
  );
});
