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
import type {
  MarketplaceListingComplianceStatus,
  MarketplaceListingStatus,
  MarketplaceListingVisibility,
  PharmacyMarketplaceListingRow,
} from "../types/pharmacyMarketplaceListingLifecycle.ts";

/** Public website + aggregated catalog reads. */
export const PUBLIC_MARKETPLACE_LISTING_SQL = `
  l.status = 'published'
  AND l.visibility = 'public'
  AND l.compliance_status = 'eligible'
  AND l.is_publicly_visible = true
`;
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
         l.status,
         l.visibility,
         l.compliance_status,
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
         l.status,
         l.visibility,
         l.compliance_status,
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
         status,
         visibility,
         compliance_status,
         published_at,
         unpublished_at,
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

  async countPublishedListings(pharmacyTenantId: string): Promise<number> {
    const { rows } = await postgresService.query(
      `SELECT COUNT(*)::int AS total
       FROM pharmacy_marketplace_listings
       WHERE pharmacy_tenant_id = $1
         AND status = 'published'
         AND visibility = 'public'`,
      [pharmacyTenantId],
    );
    return Number((rows[0] as { total: number }).total ?? 0);
  }

  async findListingById(
    listingId: string,
    pharmacyTenantId: string,
  ): Promise<PharmacyMarketplaceListingRow | null> {
    const { rows } = await postgresService.query(
      `SELECT
         l.id::text,
         l.pharmacy_tenant_id::text,
         l.stock_item_id::text,
         l.medication_catalog_id::text,
         l.regulatory_type,
         l.public_title,
         l.public_subtitle,
         l.public_description,
         l.public_price::text,
         l.currency,
         l.image_url,
         l.category_label,
         l.status,
         l.visibility,
         l.compliance_status,
         l.is_publicly_visible,
         l.published_at,
         l.unpublished_at,
         l.created_by_user_id::text,
         l.created_at,
         l.updated_at,
         si.medication_name,
         si.quantity_available
       FROM pharmacy_marketplace_listings l
       JOIN pharmacy_stock_items si ON si.id = l.stock_item_id
       WHERE l.id = $1 AND l.pharmacy_tenant_id = $2`,
      [listingId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    return rowToListingRow(rows[0] as Record<string, unknown>);
  }

  async listTenantListings(
    pharmacyTenantId: string,
    opts: { limit?: number; offset?: number; status?: MarketplaceListingStatus | null } = {},
  ): Promise<PharmacyMarketplaceListingRow[]> {
    const limit = Math.min(Math.max(opts.limit ?? 100, 1), 200);
    const offset = Math.max(opts.offset ?? 0, 0);
    const params: unknown[] = [pharmacyTenantId];
    let statusClause = "";
    if (opts.status) {
      params.push(opts.status);
      statusClause = ` AND l.status = $${params.length}`;
    }
    params.push(limit, offset);
    const { rows } = await postgresService.query(
      `SELECT
         l.id::text,
         l.pharmacy_tenant_id::text,
         l.stock_item_id::text,
         l.medication_catalog_id::text,
         l.regulatory_type,
         l.public_title,
         l.public_subtitle,
         l.public_description,
         l.public_price::text,
         l.currency,
         l.image_url,
         l.category_label,
         l.status,
         l.visibility,
         l.compliance_status,
         l.is_publicly_visible,
         l.published_at,
         l.unpublished_at,
         l.created_by_user_id::text,
         l.created_at,
         l.updated_at,
         si.medication_name,
         si.quantity_available
       FROM pharmacy_marketplace_listings l
       JOIN pharmacy_stock_items si ON si.id = l.stock_item_id
       WHERE l.pharmacy_tenant_id = $1${statusClause}
       ORDER BY l.updated_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return (rows as Record<string, unknown>[]).map(rowToListingRow);
  }

  async listPublicPublishedListings(opts: {
    limit?: number;
    offset?: number;
  } = {}): Promise<
    Array<{
      listingId: string;
      pharmacyTenantId: string;
      pharmacyDisplayName: string;
      publicTitle: string;
      publicSubtitle: string | null;
      publicDescription: string | null;
      publicPrice: string | null;
      currency: string;
      imageUrl: string | null;
      categoryLabel: string | null;
      regulatoryType: string;
    }>
  > {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
    const offset = Math.max(opts.offset ?? 0, 0);
    const { rows } = await postgresService.query(
      `SELECT
         l.id::text AS listing_id,
         l.pharmacy_tenant_id::text,
         COALESCE(t.name, 'Pharmacy') AS pharmacy_display_name,
         l.public_title,
         l.public_subtitle,
         l.public_description,
         l.public_price::text,
         l.currency,
         l.image_url,
         l.category_label,
         l.regulatory_type
       FROM pharmacy_marketplace_listings l
       JOIN pharmacy_stock_items si ON si.id = l.stock_item_id
       LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
       LEFT JOIN tenants t ON t.id = l.pharmacy_tenant_id
       WHERE ${PUBLIC_MARKETPLACE_LISTING_SQL}
         AND ${MARKETPLACE_ELIGIBILITY_SQL}
       ORDER BY l.published_at DESC NULLS LAST, l.updated_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    return (rows as Record<string, unknown>[]).map((r) => ({
      listingId: String(r.listing_id),
      pharmacyTenantId: String(r.pharmacy_tenant_id),
      pharmacyDisplayName: String(r.pharmacy_display_name),
      publicTitle: String(r.public_title),
      publicSubtitle: r.public_subtitle == null ? null : String(r.public_subtitle),
      publicDescription: r.public_description == null
        ? null
        : String(r.public_description),
      publicPrice: r.public_price == null ? null : String(r.public_price),
      currency: String(r.currency ?? "EUR"),
      imageUrl: r.image_url == null ? null : String(r.image_url),
      categoryLabel: r.category_label == null ? null : String(r.category_label),
      regulatoryType: String(r.regulatory_type),
    }));
  }

  async upsertListing(input: {
    pharmacyTenantId: string;
    stockItemId: string;
    medicationCatalogId?: string | null;
    regulatoryType: ProductRegulationType;
    publicTitle: string;
    publicSubtitle: string | null;
    publicDescription: string | null;
    publicPrice: string | null;
    imageUrl: string | null;
    categoryLabel: string | null;
    isPubliclyVisible: boolean;
    status?: MarketplaceListingStatus;
    visibility?: MarketplaceListingVisibility;
    complianceStatus?: MarketplaceListingComplianceStatus;
    createdByUserId?: string | null;
  }): Promise<PharmacyMarketplaceListing> {
    const { rows } = await postgresService.query(
      `INSERT INTO pharmacy_marketplace_listings (
         pharmacy_tenant_id,
         stock_item_id,
         medication_catalog_id,
         regulatory_type,
         public_title,
         public_subtitle,
         public_description,
         public_price,
         image_url,
         category_label,
         is_publicly_visible,
         status,
         visibility,
         compliance_status,
         created_by_user_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::numeric, $9, $10, $11, $12, $13, $14, $15)
       ON CONFLICT (pharmacy_tenant_id, stock_item_id)
       DO UPDATE SET
         medication_catalog_id = COALESCE(EXCLUDED.medication_catalog_id, pharmacy_marketplace_listings.medication_catalog_id),
         regulatory_type = EXCLUDED.regulatory_type,
         public_title = EXCLUDED.public_title,
         public_subtitle = EXCLUDED.public_subtitle,
         public_description = EXCLUDED.public_description,
         public_price = EXCLUDED.public_price,
         image_url = EXCLUDED.image_url,
         category_label = EXCLUDED.category_label,
         is_publicly_visible = EXCLUDED.is_publicly_visible,
         status = EXCLUDED.status,
         visibility = EXCLUDED.visibility,
         compliance_status = EXCLUDED.compliance_status,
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
         status,
         visibility,
         compliance_status,
         published_at,
         unpublished_at,
         created_at,
         updated_at`,
      [
        input.pharmacyTenantId,
        input.stockItemId,
        input.medicationCatalogId ?? null,
        input.regulatoryType,
        input.publicTitle,
        input.publicSubtitle,
        input.publicDescription,
        input.publicPrice,
        input.imageUrl,
        input.categoryLabel,
        input.isPubliclyVisible,
        input.status ?? (input.isPubliclyVisible ? "published" : "draft"),
        input.visibility ?? (input.isPubliclyVisible ? "public" : "hidden"),
        input.complianceStatus ?? "eligible",
        input.createdByUserId ?? null,
      ],
    );
    return rowToListing(rows[0] as Record<string, unknown>);
  }

  async setListingPublicationState(input: {
    listingId: string;
    pharmacyTenantId: string;
    status: MarketplaceListingStatus;
    visibility: MarketplaceListingVisibility;
    complianceStatus: MarketplaceListingComplianceStatus;
    isPubliclyVisible: boolean;
    publishedAt?: string | null;
    unpublishedAt?: string | null;
  }): Promise<PharmacyMarketplaceListingRow | null> {
    const { rows } = await postgresService.query(
      `UPDATE pharmacy_marketplace_listings
       SET
         status = $3,
         visibility = $4,
         compliance_status = $5,
         is_publicly_visible = $6,
         published_at = $7,
         unpublished_at = $8,
         updated_at = now()
       WHERE id = $1 AND pharmacy_tenant_id = $2
       RETURNING
         id::text,
         pharmacy_tenant_id::text,
         stock_item_id::text,
         medication_catalog_id::text,
         regulatory_type,
         public_title,
         public_subtitle,
         public_description,
         public_price::text,
         currency,
         image_url,
         category_label,
         status,
         visibility,
         compliance_status,
         is_publicly_visible,
         published_at,
         unpublished_at,
         created_by_user_id::text,
         created_at,
         updated_at`,
      [
        input.listingId,
        input.pharmacyTenantId,
        input.status,
        input.visibility,
        input.complianceStatus,
        input.isPubliclyVisible,
        input.publishedAt ?? null,
        input.unpublishedAt ?? null,
      ],
    );
    if (rows.length === 0) return null;
    return rowToListingRow(rows[0] as Record<string, unknown>);
  }

  async patchListingFields(
    listingId: string,
    pharmacyTenantId: string,
    fields: {
      publicTitle?: string;
      publicSubtitle?: string | null;
      publicDescription?: string | null;
      publicPrice?: string | null;
      imageUrl?: string | null;
      categoryLabel?: string | null;
      regulatoryType?: ProductRegulationType;
      complianceStatus?: MarketplaceListingComplianceStatus;
    },
  ): Promise<PharmacyMarketplaceListingRow | null> {
    const sets: string[] = ["updated_at = now()"];
    const params: unknown[] = [listingId, pharmacyTenantId];
    let idx = 3;
    if (fields.publicTitle !== undefined) {
      sets.push(`public_title = $${idx++}`);
      params.push(fields.publicTitle);
    }
    if (fields.publicSubtitle !== undefined) {
      sets.push(`public_subtitle = $${idx++}`);
      params.push(fields.publicSubtitle);
    }
    if (fields.publicDescription !== undefined) {
      sets.push(`public_description = $${idx++}`);
      params.push(fields.publicDescription);
    }
    if (fields.publicPrice !== undefined) {
      sets.push(`public_price = $${idx++}::numeric`);
      params.push(fields.publicPrice);
    }
    if (fields.imageUrl !== undefined) {
      sets.push(`image_url = $${idx++}`);
      params.push(fields.imageUrl);
    }
    if (fields.categoryLabel !== undefined) {
      sets.push(`category_label = $${idx++}`);
      params.push(fields.categoryLabel);
    }
    if (fields.regulatoryType !== undefined) {
      sets.push(`regulatory_type = $${idx++}`);
      params.push(fields.regulatoryType);
    }
    if (fields.complianceStatus !== undefined) {
      sets.push(`compliance_status = $${idx++}`);
      params.push(fields.complianceStatus);
    }
    const { rows } = await postgresService.query(
      `UPDATE pharmacy_marketplace_listings l
       SET ${sets.join(", ")}
       FROM pharmacy_stock_items si
       WHERE l.id = $1 AND l.pharmacy_tenant_id = $2 AND si.id = l.stock_item_id
       RETURNING
         l.id::text,
         l.pharmacy_tenant_id::text,
         l.stock_item_id::text,
         l.medication_catalog_id::text,
         l.regulatory_type,
         l.public_title,
         l.public_subtitle,
         l.public_description,
         l.public_price::text,
         l.currency,
         l.image_url,
         l.category_label,
         l.status,
         l.visibility,
         l.compliance_status,
         l.is_publicly_visible,
         l.published_at,
         l.unpublished_at,
         l.created_by_user_id::text,
         l.created_at,
         l.updated_at,
         si.medication_name,
         si.quantity_available`,
      params,
    );
    if (rows.length === 0) return null;
    return rowToListingRow(rows[0] as Record<string, unknown>);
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
    status: row.status ? String(row.status) as PharmacyMarketplaceProductListItem["status"] : null,
    visibility: row.visibility
      ? String(row.visibility) as PharmacyMarketplaceProductListItem["visibility"]
      : null,
    complianceStatus: row.compliance_status
      ? String(row.compliance_status) as PharmacyMarketplaceProductListItem["complianceStatus"]
      : null,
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
    status: String(row.status ?? "draft") as PharmacyMarketplaceListing["status"],
    visibility: String(row.visibility ?? "hidden") as PharmacyMarketplaceListing["visibility"],
    complianceStatus: String(row.compliance_status ?? "eligible") as PharmacyMarketplaceListing["complianceStatus"],
    publishedAt: row.published_at ? String(row.published_at) : null,
    unpublishedAt: row.unpublished_at ? String(row.unpublished_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function rowToListingRow(row: Record<string, unknown>): PharmacyMarketplaceListingRow {
  return {
    id: String(row.id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    stockItemId: String(row.stock_item_id),
    medicationCatalogId: row.medication_catalog_id
      ? String(row.medication_catalog_id)
      : null,
    regulatoryType: String(row.regulatory_type),
    publicTitle: String(row.public_title),
    publicSubtitle: row.public_subtitle ? String(row.public_subtitle) : null,
    publicDescription: row.public_description
      ? String(row.public_description)
      : null,
    publicPrice: row.public_price ? String(row.public_price) : null,
    currency: String(row.currency ?? "EUR"),
    imageUrl: row.image_url ? String(row.image_url) : null,
    categoryLabel: row.category_label ? String(row.category_label) : null,
    status: String(row.status ?? "draft") as PharmacyMarketplaceListingRow["status"],
    visibility: String(row.visibility ?? "hidden") as PharmacyMarketplaceListingRow["visibility"],
    complianceStatus: String(row.compliance_status ?? "eligible") as PharmacyMarketplaceListingRow["complianceStatus"],
    isPubliclyVisible: Boolean(row.is_publicly_visible),
    publishedAt: row.published_at ? String(row.published_at) : null,
    unpublishedAt: row.unpublished_at ? String(row.unpublished_at) : null,
    createdByUserId: row.created_by_user_id ? String(row.created_by_user_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    medicationName: row.medication_name ? String(row.medication_name) : undefined,
    quantityAvailable: row.quantity_available != null
      ? Number(row.quantity_available)
      : undefined,
  };
}
