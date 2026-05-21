/**
 * Shared WHERE builder for marketplace product list + facet counts.
 */

import type { MarketplaceCatalogSegment } from "../catalog/marketplaceProductCategoryTree.ts";
import {
  findMarketplaceSubcategoryDef,
  marketplaceSegmentForSubcategory,
} from "../catalog/marketplaceProductCategoryTree.ts";
import type { MarketplaceListingSubcategory } from "../catalog/marketplaceProductCategoryTree.ts";
import type { ProductRegulationType } from "../../supplier/types/b2bSupplierProduct.ts";

export const MARKETPLACE_ELIGIBILITY_SQL = `
  si.availability_status <> 'not_stocked_anymore'
  AND si.availability_status <> 'controlled_stock_requires_validation'
  AND (
    mc.id IS NULL
    OR (
      COALESCE(mc.is_marketplace_eligible, false) = true
      AND mc.marketplace_block_reason IS NULL
    )
  )
`;

const PARAPHARMACY_REG_TYPES = [
  "parapharmacy",
  "wellness",
  "cosmetic",
  "supplement",
  "fitness",
  "wearable",
] as const;

function segmentCondition(segment: MarketplaceCatalogSegment): string {
  if (segment === "parapharmacy") {
    const types = PARAPHARMACY_REG_TYPES.map((t) => `'${t}'`).join(", ");
    return `(COALESCE(mc.is_parapharmacy, false) = true OR l.regulatory_type IN (${types}))`;
  }
  return `(COALESCE(mc.is_parapharmacy, false) = false OR mc.id IS NULL)`;
}

export interface MarketplaceProductFilterInput {
  search?: string | null;
  catalogSegment?: MarketplaceCatalogSegment;
  listingSubcategory?: MarketplaceListingSubcategory;
  visibleOnly?: boolean;
  hiddenOnly?: boolean;
  regulatoryType?: ProductRegulationType | null;
  lowStockOnly?: boolean;
}

export function buildMarketplaceProductWhere(
  pharmacyTenantId: string,
  filters: MarketplaceProductFilterInput,
): { where: string[]; params: unknown[] } {
  const where = [
    "si.pharmacy_tenant_id = $1",
    MARKETPLACE_ELIGIBILITY_SQL,
  ];
  const params: unknown[] = [pharmacyTenantId];
  let idx = 2;

  const subDef = filters.listingSubcategory
    ? findMarketplaceSubcategoryDef(filters.listingSubcategory)
    : undefined;
  const segment = filters.catalogSegment ??
    (filters.listingSubcategory
      ? marketplaceSegmentForSubcategory(filters.listingSubcategory)
      : undefined);

  if (subDef) {
    where.push(`(${subDef.conditionSql})`);
  } else if (segment) {
    where.push(segmentCondition(segment));
  }

  if (filters.search?.trim()) {
    const term = `%${filters.search.trim()}%`;
    where.push(
      `(si.medication_name ILIKE $${idx} OR si.medication_code ILIKE $${idx} OR COALESCE(l.public_title, '') ILIKE $${idx})`,
    );
    params.push(term);
    idx++;
  }

  if (filters.visibleOnly) {
    where.push(`COALESCE(l.is_publicly_visible, false) = true`);
  }
  if (filters.hiddenOnly) {
    where.push(`COALESCE(l.is_publicly_visible, false) = false`);
  }
  if (filters.regulatoryType) {
    where.push(`l.regulatory_type = $${idx}`);
    params.push(filters.regulatoryType);
    idx++;
  }
  if (filters.lowStockOnly) {
    where.push(
      `si.quantity_available <= si.reorder_threshold AND si.availability_status <> 'not_stocked_anymore'`,
    );
  }

  return { where, params };
}
