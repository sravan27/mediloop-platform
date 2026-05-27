/**
 * Integration adapters for future visibility boost wiring.
 * This PR only attaches disclosure metadata — no ranking destabilization in UAT.
 */

import type { BoostableSearchResult, VisibilityBoostContext } from "../services/visibilityBoostRankingService.ts";
import { applyVisibilityBoosts } from "../services/visibilityBoostRankingService.ts";

export type VisibilitySurface =
  | "public_pharmacy_search"
  | "public_doctor_pharmacy_discovery"
  | "marketplace_products"
  | "supplier_ordering_portal"
  | "pharmacy_marketplace_listings"
  | "supplier_product_catalog";

export interface VisibilitySurfaceAdapter {
  surface: VisibilitySurface;
  /** When true, ranking may apply applyVisibilityBoosts; otherwise metadata-only passthrough. */
  rankingEnabled: boolean;
}

export const VISIBILITY_SURFACE_ADAPTERS: VisibilitySurfaceAdapter[] = [
  { surface: "public_pharmacy_search", rankingEnabled: false },
  { surface: "public_doctor_pharmacy_discovery", rankingEnabled: false },
  { surface: "marketplace_products", rankingEnabled: false },
  { surface: "supplier_ordering_portal", rankingEnabled: false },
  { surface: "pharmacy_marketplace_listings", rankingEnabled: false },
  { surface: "supplier_product_catalog", rankingEnabled: false },
];

/**
 * Placeholder: enrich search results with boost metadata when campaigns are wired.
 */
export function enrichWithVisibilityMetadata<T extends BoostableSearchResult>(
  surface: VisibilitySurface,
  results: T[],
  context: VisibilityBoostContext = {},
): Array<T & {
  sponsoredLabel: string | null;
  boostWeight: number | null;
  campaignId: string | null;
  boostedScore: number;
}> {
  const adapter = VISIBILITY_SURFACE_ADAPTERS.find((a) => a.surface === surface);
  if (!adapter?.rankingEnabled) {
    return results.map((r) => ({
      ...r,
      sponsoredLabel: null,
      boostWeight: null,
      campaignId: null,
      boostedScore: r.baseScore,
    }));
  }
  return applyVisibilityBoosts(results, context);
}
