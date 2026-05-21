import type { MarketplaceCatalogSegment } from "../catalog/marketplaceProductCategoryTree.ts";
import type { MarketplaceListingSubcategory } from "../catalog/marketplaceProductCategoryTree.ts";

export type MarketplaceSubcategoryCounts = Partial<
  Record<MarketplaceListingSubcategory, number>
>;

export interface MarketplaceSegmentFacets {
  total: number;
  subcategories: MarketplaceSubcategoryCounts;
}

export interface PharmacyMarketplaceFacets {
  total: number;
  pharmacy: number;
  parapharmacy: number;
  published: number;
  unpublished: number;
  segments: Record<MarketplaceCatalogSegment, MarketplaceSegmentFacets>;
}
