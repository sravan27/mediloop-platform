import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  ALL_MARKETPLACE_SUBCATEGORIES,
  MARKETPLACE_PRODUCT_CATEGORY_TREE,
} from "../catalog/marketplaceProductCategoryTree.ts";
import type { MarketplaceListingSubcategory } from "../catalog/marketplaceProductCategoryTree.ts";
import type { ProductRegulationType } from "../../supplier/types/b2bSupplierProduct.ts";
import { isStockEligibleForPharmacyMarketplace } from "../compliance/pharmacyMarketplaceCompliance.ts";
import type { PharmacyMarketplaceFacets } from "../types/pharmacyMarketplaceFacets.ts";
import type {
  PharmacyMarketplaceListing,
  PharmacyMarketplaceProductListItem,
} from "../types/pharmacyMarketplaceProduct.ts";
import type { MedicationAvailabilityStatus } from "../types/statuses.ts";
import {
  buildMarketplaceProductWhere,
  MARKETPLACE_ELIGIBILITY_SQL,
  type MarketplaceProductFilterInput,
} from "./marketplaceProductWhereClause.ts";

export type MarketplaceProductSortKey = "name" | "updated" | "visibility";

export interface PharmacyMarketplaceProductFilters
  extends MarketplaceProductFilterInput {
  sortBy?: MarketplaceProductSortKey;
  sortDir?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export class PharmacyMarketplaceListingRepository {
  async listEligibleProducts(
    pharmacyTenantId: string,
    filters: PharmacyMarketplaceProductFilters = {},
  ): Promise<PharmacyMarketplaceProductListItem[]> {
    const { where, params } = buildMarketplaceProductWhere(pharmacyTenantId, filters);
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
    const offset = Math.max(filters.offset ?? 0, 0);
    params.push(limit, offset);
    const orderBy = buildOrderBy(filters.sortBy, filters.sortDir);

    const { rows } = await postgresService.query(
      `SELECT
         si.id::text AS stock_item_id,
         l.id::text AS listing_id,
         si.medication_code,
         si.medication_code_system,
         si.medication_name,
         si.medication_catalog_id::text AS medication_catalog_id,
         COALESCE(mc.normalized_display_name, mc.name) AS catalog_display_name,
         si.quantity_available,
         si.reorder_threshold,
         si.availability_status,
         si.sale_price,
         l.regulatory_type,
         COALESCE(l.public_title, si.medication_name) AS public_title,
         l.public_subtitle,
         l.public_description,
         l.public_price::text AS public_price,
         l.image_url,
         l.category_label,
         COALESCE(l.is_publicly_visible, false) AS is_publicly_visible,
         (l.id IS NOT NULL) AS has_listing,
         COALESCE(mc.is_parapharmacy, false) AS is_parapharmacy
       FROM pharmacy_stock_items si
       LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
       LEFT JOIN pharmacy_marketplace_listings l
         ON l.stock_item_id = si.id
        AND l.pharmacy_tenant_id = si.pharmacy_tenant_id
       WHERE ${where.join(" AND ")}
       ORDER BY ${orderBy}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );

    return (rows as Record<string, unknown>[]).map(rowToListItem);
  }

  async countEligibleProducts(
    pharmacyTenantId: string,
    filters: PharmacyMarketplaceProductFilters = {},
  ): Promise<number> {
    const { where, params } = buildMarketplaceProductWhere(pharmacyTenantId, filters);
    const { rows } = await postgresService.query(
      `SELECT COUNT(*)::int AS total
       FROM pharmacy_stock_items si
       LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
       LEFT JOIN pharmacy_marketplace_listings l
         ON l.stock_item_id = si.id
        AND l.pharmacy_tenant_id = si.pharmacy_tenant_id
       WHERE ${where.join(" AND ")}`,
      params,
    );
    return Number((rows[0] as { total: number }).total ?? 0);
  }

  async findEligibleStockRow(
    stockItemId: string,
    pharmacyTenantId: string,
  ): Promise<{
    stockItemId: string;
    medicationName: string;
    medicationCatalogId: string | null;
    quantityAvailable: number;
    reorderThreshold: number;
    availabilityStatus: MedicationAvailabilityStatus;
    salePrice: number | null;
    prescriptionRequired: boolean;
    securedPrescriptionRequired: boolean;
    controlledSubstanceFlag: boolean;
    isParapharmacy: boolean;
  } | null> {
    const { rows } = await postgresService.query(
      `SELECT
         si.id::text AS stock_item_id,
         si.medication_name,
         si.medication_catalog_id::text AS medication_catalog_id,
         si.quantity_available,
         si.reorder_threshold,
         si.availability_status,
         si.sale_price,
         COALESCE(mc.prescription_required, false) AS prescription_required,
         COALESCE(mc.requires_secure_flow, false) AS secured_prescription_required,
         COALESCE(mc.is_controlled, false) AS controlled_substance_flag,
         mc.is_marketplace_eligible AS catalog_marketplace_eligible,
         mc.marketplace_block_reason AS catalog_marketplace_block_reason,
         COALESCE(mc.is_parapharmacy, false) AS is_parapharmacy
       FROM pharmacy_stock_items si
       LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
       WHERE si.id = $1
         AND si.pharmacy_tenant_id = $2`,
      [stockItemId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    const row = rows[0] as Record<string, unknown>;
    const flags = {
      prescriptionRequired: Boolean(row.prescription_required),
      securedPrescriptionRequired: Boolean(row.secured_prescription_required),
      controlledSubstanceFlag: Boolean(row.controlled_substance_flag),
      availabilityStatus: String(row.availability_status),
      catalogMarketplaceEligible: row.catalog_marketplace_eligible == null
        ? null
        : Boolean(row.catalog_marketplace_eligible),
      catalogMarketplaceBlockReason: row.catalog_marketplace_block_reason == null
        ? null
        : String(row.catalog_marketplace_block_reason),
    };
    if (!isStockEligibleForPharmacyMarketplace(flags)) return null;

    return {
      stockItemId: String(row.stock_item_id),
      medicationName: String(row.medication_name),
      medicationCatalogId: row.medication_catalog_id
        ? String(row.medication_catalog_id)
        : null,
      quantityAvailable: Number(row.quantity_available),
      reorderThreshold: Number(row.reorder_threshold),
      salePrice: row.sale_price != null ? Number(row.sale_price) : null,
      prescriptionRequired: flags.prescriptionRequired,
      securedPrescriptionRequired: flags.securedPrescriptionRequired,
      controlledSubstanceFlag: flags.controlledSubstanceFlag,
      availabilityStatus: flags.availabilityStatus as MedicationAvailabilityStatus,
      isParapharmacy: Boolean(row.is_parapharmacy),
    };
  }

  async findProductByStockItemId(
    stockItemId: string,
    pharmacyTenantId: string,
  ): Promise<PharmacyMarketplaceProductListItem | null> {
    const items = await this.listEligibleProducts(pharmacyTenantId, {
      search: null,
      limit: 1,
      offset: 0,
    });
    void items;
    const { rows } = await postgresService.query(
      `SELECT
         si.id::text AS stock_item_id,
         l.id::text AS listing_id,
         si.medication_code,
         si.medication_code_system,
         si.medication_name,
         si.medication_catalog_id::text AS medication_catalog_id,
         COALESCE(mc.normalized_display_name, mc.name) AS catalog_display_name,
         si.quantity_available,
         si.reorder_threshold,
         si.availability_status,
         si.sale_price,
         l.regulatory_type,
         COALESCE(l.public_title, si.medication_name) AS public_title,
         l.public_subtitle,
         l.public_description,
         l.public_price::text AS public_price,
         l.image_url,
         l.category_label,
         COALESCE(l.is_publicly_visible, false) AS is_publicly_visible,
         (l.id IS NOT NULL) AS has_listing,
         COALESCE(mc.is_parapharmacy, false) AS is_parapharmacy
       FROM pharmacy_stock_items si
       LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
       LEFT JOIN pharmacy_marketplace_listings l
         ON l.stock_item_id = si.id
        AND l.pharmacy_tenant_id = si.pharmacy_tenant_id
       WHERE si.id = $1
         AND si.pharmacy_tenant_id = $2
         AND ${MARKETPLACE_ELIGIBILITY_SQL}`,
      [stockItemId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    return rowToListItem(rows[0] as Record<string, unknown>);
  }

  async findListingByStockItemId(
    stockItemId: string,
    pharmacyTenantId: string,
  ): Promise<PharmacyMarketplaceListing | null> {
    const { rows } = await postgresService.query(
      `SELECT
         id::text,
         pharmacy_tenant_id::text,
         stock_item_id::text,
         regulatory_type,
         public_title,
         public_subtitle,
         public_description,
         public_price::text,
         image_url,
         category_label,
         is_publicly_visible,
         created_at,
         updated_at
       FROM pharmacy_marketplace_listings
       WHERE stock_item_id = $1
         AND pharmacy_tenant_id = $2`,
      [stockItemId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    return rowToListing(rows[0] as Record<string, unknown>);
  }

  async upsertListing(input: {
    pharmacyTenantId: string;
    stockItemId: string;
    regulatoryType: ProductRegulationType;
    publicTitle: string;
    publicSubtitle: string | null;
    publicDescription: string | null;
    publicPrice: string | null;
    imageUrl: string | null;
    categoryLabel: string | null;
    isPubliclyVisible: boolean;
  }): Promise<PharmacyMarketplaceListing> {
    const { rows } = await postgresService.query(
      `INSERT INTO pharmacy_marketplace_listings (
         pharmacy_tenant_id,
         stock_item_id,
         regulatory_type,
         public_title,
         public_subtitle,
         public_description,
         public_price,
         image_url,
         category_label,
         is_publicly_visible
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::numeric, $8, $9, $10)
       ON CONFLICT (pharmacy_tenant_id, stock_item_id)
       DO UPDATE SET
         regulatory_type = EXCLUDED.regulatory_type,
         public_title = EXCLUDED.public_title,
         public_subtitle = EXCLUDED.public_subtitle,
         public_description = EXCLUDED.public_description,
         public_price = EXCLUDED.public_price,
         image_url = EXCLUDED.image_url,
         category_label = EXCLUDED.category_label,
         is_publicly_visible = EXCLUDED.is_publicly_visible,
         updated_at = now()
       RETURNING
         id::text,
         pharmacy_tenant_id::text,
         stock_item_id::text,
         regulatory_type,
         public_title,
         public_subtitle,
         public_description,
         public_price::text,
         image_url,
         category_label,
         is_publicly_visible,
         created_at,
         updated_at`,
      [
        input.pharmacyTenantId,
        input.stockItemId,
        input.regulatoryType,
        input.publicTitle,
        input.publicSubtitle,
        input.publicDescription,
        input.publicPrice,
        input.imageUrl,
        input.categoryLabel,
        input.isPubliclyVisible,
      ],
    );
    return rowToListing(rows[0] as Record<string, unknown>);
  }

  async countFacets(
    pharmacyTenantId: string,
    filters: MarketplaceProductFilterInput = {},
  ): Promise<PharmacyMarketplaceFacets> {
    const { where, params } = buildMarketplaceProductWhere(pharmacyTenantId, {
      ...filters,
      catalogSegment: undefined,
      listingSubcategory: undefined,
      visibleOnly: undefined,
      hiddenOnly: undefined,
    });
    const whereSql = where.join(" AND ");

    const subSelects = ALL_MARKETPLACE_SUBCATEGORIES.map(
      (sub) =>
        `COUNT(*) FILTER (WHERE ${sub.conditionSql})::int AS sub_${sub.key}`,
    ).join(",\n         ");

    const { rows } = await postgresService.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (
           WHERE COALESCE(mc.is_parapharmacy, false) = false OR mc.id IS NULL
         )::int AS pharmacy,
         COUNT(*) FILTER (
           WHERE COALESCE(mc.is_parapharmacy, false) = true
              OR l.regulatory_type IN ('parapharmacy', 'wellness', 'cosmetic', 'supplement', 'fitness', 'wearable')
         )::int AS parapharmacy,
         COUNT(*) FILTER (WHERE COALESCE(l.is_publicly_visible, false) = true)::int AS published,
         COUNT(*) FILTER (WHERE COALESCE(l.is_publicly_visible, false) = false)::int AS unpublished,
         ${subSelects}
       FROM pharmacy_stock_items si
       LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
       LEFT JOIN pharmacy_marketplace_listings l
         ON l.stock_item_id = si.id
        AND l.pharmacy_tenant_id = si.pharmacy_tenant_id
       WHERE ${whereSql}`,
      params,
    );

    const row = rows[0] as Record<string, number>;
    const segments = {
      pharmacy: { total: Number(row.pharmacy ?? 0), subcategories: {} },
      parapharmacy: { total: Number(row.parapharmacy ?? 0), subcategories: {} },
    } as PharmacyMarketplaceFacets["segments"];

    for (const cat of MARKETPLACE_PRODUCT_CATEGORY_TREE) {
      for (const sub of cat.subcategories) {
        segments[cat.segment].subcategories[
          sub.key as MarketplaceListingSubcategory
        ] = Number(row[`sub_${sub.key}`] ?? 0);
      }
    }

    return {
      total: Number(row.total ?? 0),
      pharmacy: Number(row.pharmacy ?? 0),
      parapharmacy: Number(row.parapharmacy ?? 0),
      published: Number(row.published ?? 0),
      unpublished: Number(row.unpublished ?? 0),
      segments,
    };
  }
}

function buildOrderBy(
  sortBy: MarketplaceProductSortKey | undefined,
  sortDir: "asc" | "desc" | undefined,
): string {
  const dir = sortDir === "desc" ? "DESC" : "ASC";
  switch (sortBy) {
    case "visibility":
      return `COALESCE(l.is_publicly_visible, false) ${dir}, si.medication_name ASC`;
    case "updated":
      return `COALESCE(l.updated_at, si.updated_at) ${dir} NULLS LAST, si.medication_name ASC`;
    case "name":
    default:
      return `si.medication_name ${dir}`;
  }
}

function rowToListItem(row: Record<string, unknown>): PharmacyMarketplaceProductListItem {
  const qty = Number(row.quantity_available);
  const threshold = Number(row.reorder_threshold);
  const status = String(row.availability_status);
  return {
    stockItemId: String(row.stock_item_id),
    listingId: row.listing_id ? String(row.listing_id) : null,
    medicationCode: String(row.medication_code),
    medicationCodeSystem: row.medication_code_system as PharmacyMarketplaceProductListItem["medicationCodeSystem"],
    medicationName: String(row.medication_name),
    medicationCatalogId: row.medication_catalog_id
      ? String(row.medication_catalog_id)
      : null,
    catalogDisplayName: row.catalog_display_name
      ? String(row.catalog_display_name)
      : null,
    quantityAvailable: qty,
    reorderThreshold: threshold,
    availabilityStatus: status as PharmacyMarketplaceProductListItem["availabilityStatus"],
    isLowStock:
      status !== "not_stocked_anymore" && qty <= threshold,
    salePrice: row.sale_price != null ? Number(row.sale_price) : null,
    regulatoryType: row.regulatory_type
      ? (String(row.regulatory_type) as ProductRegulationType)
      : null,
    publicTitle: String(row.public_title),
    publicSubtitle: row.public_subtitle ? String(row.public_subtitle) : null,
    publicDescription: row.public_description
      ? String(row.public_description)
      : null,
    publicPrice: row.public_price ? String(row.public_price) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    categoryLabel: row.category_label ? String(row.category_label) : null,
    isPubliclyVisible: Boolean(row.is_publicly_visible),
    hasListing: Boolean(row.has_listing),
    isParapharmacy: Boolean(row.is_parapharmacy),
  };
}

function rowToListing(row: Record<string, unknown>): PharmacyMarketplaceListing {
  return {
    id: String(row.id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    stockItemId: String(row.stock_item_id),
    regulatoryType: String(row.regulatory_type) as ProductRegulationType,
    publicTitle: String(row.public_title),
    publicSubtitle: row.public_subtitle ? String(row.public_subtitle) : null,
    publicDescription: row.public_description
      ? String(row.public_description)
      : null,
    publicPrice: row.public_price ? String(row.public_price) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    categoryLabel: row.category_label ? String(row.category_label) : null,
    isPubliclyVisible: Boolean(row.is_publicly_visible),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}
