import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  parseAvailableQuantity,
  resolveSupplierMarketplaceAvailability,
  SUPPLIER_CATALOG_PUBLIC_AVAILABILITY_SQL,
} from "../services/supplierMarketplaceAvailability.ts";
import type { B2bProductAvailabilityStatus } from "../types/b2bSupplierProduct.ts";
import type {
  SupplierMarketplaceComplianceStatus,
  SupplierMarketplaceListingRow,
  SupplierMarketplaceListingStatus,
  SupplierMarketplaceListingVisibility,
} from "../types/supplierMarketplaceListingLifecycle.ts";

export const PUBLIC_SUPPLIER_MARKETPLACE_LISTING_SQL = `
  l.status = 'published'
  AND l.visibility = 'public'
  AND l.compliance_status = 'eligible'
`;

function rowToListing(row: Record<string, unknown>): SupplierMarketplaceListingRow {
  return {
    id: String(row.id),
    supplierTenantId: String(row.supplier_tenant_id),
    supplierCatalogItemId: String(row.supplier_catalog_item_id),
    title: String(row.title),
    description: row.description != null ? String(row.description) : null,
    publicPriceCents: Number(row.public_price_cents),
    currency: String(row.currency),
    imagesJson: row.images_json ?? null,
    category: String(row.category),
    subcategory: row.subcategory != null ? String(row.subcategory) : null,
    status: String(row.status) as SupplierMarketplaceListingRow["status"],
    visibility: String(row.visibility) as SupplierMarketplaceListingRow["visibility"],
    complianceStatus: String(
      row.compliance_status,
    ) as SupplierMarketplaceListingRow["complianceStatus"],
    publishedAt: row.published_at != null ? String(row.published_at) : null,
    unpublishedAt: row.unpublished_at != null ? String(row.unpublished_at) : null,
    createdByUserId: row.created_by_user_id != null
      ? String(row.created_by_user_id)
      : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    supplierSku: row.supplier_sku != null ? String(row.supplier_sku) : undefined,
    catalogDisplayName: row.catalog_display_name != null
      ? String(row.catalog_display_name)
      : undefined,
  };
}

const LISTING_SELECT = `
  l.id::text,
  l.supplier_tenant_id::text,
  l.supplier_catalog_item_id::text,
  l.title,
  l.description,
  l.public_price_cents,
  l.currency,
  l.images_json,
  l.category,
  l.subcategory,
  l.status,
  l.visibility,
  l.compliance_status,
  l.published_at,
  l.unpublished_at,
  l.created_by_user_id::text,
  l.created_at,
  l.updated_at,
  p.supplier_sku,
  p.display_name AS catalog_display_name`;

export class SupplierMarketplaceListingRepository {
  async countPublishedListings(supplierTenantId: string): Promise<number> {
    const { rows } = await postgresService.query(
      `SELECT COUNT(*)::int AS total
         FROM supplier_marketplace_listings
        WHERE supplier_tenant_id = $1
          AND status = 'published'
          AND visibility = 'public'`,
      [supplierTenantId],
    );
    return Number((rows[0] as { total: number }).total ?? 0);
  }

  async findListingById(
    listingId: string,
    supplierTenantId: string,
  ): Promise<SupplierMarketplaceListingRow | null> {
    const { rows } = await postgresService.query(
      `SELECT ${LISTING_SELECT}
         FROM supplier_marketplace_listings l
         JOIN b2b_supplier_products p ON p.id = l.supplier_catalog_item_id
        WHERE l.id = $1 AND l.supplier_tenant_id = $2`,
      [listingId, supplierTenantId],
    );
    if (rows.length === 0) return null;
    return rowToListing(rows[0] as Record<string, unknown>);
  }

  async listTenantListings(
    supplierTenantId: string,
    opts: {
      limit?: number;
      offset?: number;
      status?: SupplierMarketplaceListingStatus | null;
    } = {},
  ): Promise<SupplierMarketplaceListingRow[]> {
    const limit = Math.min(Math.max(opts.limit ?? 100, 1), 200);
    const offset = Math.max(opts.offset ?? 0, 0);
    const params: unknown[] = [supplierTenantId];
    let statusClause = "";
    if (opts.status) {
      params.push(opts.status);
      statusClause = ` AND l.status = $${params.length}`;
    }
    params.push(limit, offset);

    const { rows } = await postgresService.query(
      `SELECT ${LISTING_SELECT}
         FROM supplier_marketplace_listings l
         JOIN b2b_supplier_products p ON p.id = l.supplier_catalog_item_id
        WHERE l.supplier_tenant_id = $1${statusClause}
        ORDER BY l.updated_at DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return (rows as Record<string, unknown>[]).map(rowToListing);
  }

  async upsertFromCatalog(input: {
    supplierTenantId: string;
    supplierCatalogItemId: string;
    title: string;
    description: string | null;
    publicPriceCents: number;
    currency: string;
    imagesJson: unknown | null;
    category: string;
    subcategory: string | null;
    complianceStatus: SupplierMarketplaceComplianceStatus;
    createdByUserId: string;
  }): Promise<SupplierMarketplaceListingRow> {
    const { rows } = await postgresService.query(
      `INSERT INTO supplier_marketplace_listings (
         supplier_tenant_id,
         supplier_catalog_item_id,
         title,
         description,
         public_price_cents,
         currency,
         images_json,
         category,
         subcategory,
         status,
         visibility,
         compliance_status,
         created_by_user_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, 'draft', 'hidden', $10, $11)
       ON CONFLICT (supplier_tenant_id, supplier_catalog_item_id)
       DO UPDATE SET
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         public_price_cents = EXCLUDED.public_price_cents,
         currency = EXCLUDED.currency,
         images_json = EXCLUDED.images_json,
         category = EXCLUDED.category,
         subcategory = EXCLUDED.subcategory,
         compliance_status = EXCLUDED.compliance_status,
         updated_at = NOW()
       RETURNING id::text`,
      [
        input.supplierTenantId,
        input.supplierCatalogItemId,
        input.title,
        input.description,
        input.publicPriceCents,
        input.currency,
        input.imagesJson != null ? JSON.stringify(input.imagesJson) : null,
        input.category,
        input.subcategory,
        input.complianceStatus,
        input.createdByUserId,
      ],
    );
    const id = String((rows[0] as { id: string }).id);
    const listing = await this.findListingById(id, input.supplierTenantId);
    if (!listing) {
      throw new Error("supplier_marketplace_listing_load_failed");
    }
    return listing;
  }

  async patchListingFields(
    listingId: string,
    supplierTenantId: string,
    fields: {
      title?: string;
      description?: string | null;
      publicPriceCents?: number;
      imagesJson?: unknown | null;
      category?: string;
      subcategory?: string | null;
      complianceStatus?: SupplierMarketplaceComplianceStatus;
    },
  ): Promise<SupplierMarketplaceListingRow | null> {
    const sets: string[] = [];
    const params: unknown[] = [listingId, supplierTenantId];

    if (fields.title !== undefined) {
      params.push(fields.title);
      sets.push(`title = $${params.length}`);
    }
    if (fields.description !== undefined) {
      params.push(fields.description);
      sets.push(`description = $${params.length}`);
    }
    if (fields.publicPriceCents !== undefined) {
      params.push(fields.publicPriceCents);
      sets.push(`public_price_cents = $${params.length}`);
    }
    if (fields.imagesJson !== undefined) {
      params.push(
        fields.imagesJson != null ? JSON.stringify(fields.imagesJson) : null,
      );
      sets.push(`images_json = $${params.length}::jsonb`);
    }
    if (fields.category !== undefined) {
      params.push(fields.category);
      sets.push(`category = $${params.length}`);
    }
    if (fields.subcategory !== undefined) {
      params.push(fields.subcategory);
      sets.push(`subcategory = $${params.length}`);
    }
    if (fields.complianceStatus !== undefined) {
      params.push(fields.complianceStatus);
      sets.push(`compliance_status = $${params.length}`);
    }

    if (sets.length === 0) {
      return await this.findListingById(listingId, supplierTenantId);
    }

    sets.push("updated_at = NOW()");
    const { rows } = await postgresService.query(
      `UPDATE supplier_marketplace_listings
          SET ${sets.join(", ")}
        WHERE id = $1 AND supplier_tenant_id = $2
        RETURNING id::text`,
      params,
    );
    if (rows.length === 0) return null;
    return await this.findListingById(listingId, supplierTenantId);
  }

  async setListingPublicationState(input: {
    listingId: string;
    supplierTenantId: string;
    status: SupplierMarketplaceListingStatus;
    visibility: SupplierMarketplaceListingVisibility;
    complianceStatus: SupplierMarketplaceComplianceStatus;
    publishedAt: string | null;
    unpublishedAt: string | null;
  }): Promise<SupplierMarketplaceListingRow | null> {
    const { rows } = await postgresService.query(
      `UPDATE supplier_marketplace_listings
          SET status = $3,
              visibility = $4,
              compliance_status = $5,
              published_at = $6,
              unpublished_at = $7,
              updated_at = NOW()
        WHERE id = $1 AND supplier_tenant_id = $2
        RETURNING id::text`,
      [
        input.listingId,
        input.supplierTenantId,
        input.status,
        input.visibility,
        input.complianceStatus,
        input.publishedAt,
        input.unpublishedAt,
      ],
    );
    if (rows.length === 0) return null;
    return await this.findListingById(input.listingId, input.supplierTenantId);
  }

  async listPublicPublishedListings(opts: {
    limit?: number;
    offset?: number;
  } = {}): Promise<
    Array<{
      listingId: string;
      supplierTenantId: string;
      supplierDisplayName: string;
      publicTitle: string;
      publicSubtitle: string | null;
      publicDescription: string | null;
      publicPrice: string | null;
      currency: string;
      imageUrl: string | null;
      categoryLabel: string | null;
      regulatoryType: string;
      publicAvailability: "available" | "limited";
    }>
  > {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
    const offset = Math.max(opts.offset ?? 0, 0);
    const { rows } = await postgresService.query(
      `SELECT
         l.id::text AS listing_id,
         l.supplier_tenant_id::text,
         COALESCE(st.trading_name, st.legal_name, 'Supplier') AS supplier_display_name,
         l.title AS public_title,
         NULL::text AS public_subtitle,
         l.description AS public_description,
         (l.public_price_cents::numeric / 100.0)::text AS public_price,
         l.currency,
         CASE
           WHEN l.images_json IS NOT NULL AND jsonb_typeof(l.images_json) = 'array'
             AND jsonb_array_length(l.images_json) > 0
           THEN l.images_json->>0
           ELSE NULL
         END AS image_url,
         l.category AS category_label,
         p.regulatory_type,
         p.available_quantity::text AS available_quantity,
         p.availability_status
       FROM supplier_marketplace_listings l
       JOIN b2b_supplier_products p ON p.id = l.supplier_catalog_item_id
       JOIN supplier_tenants st ON st.tenant_id = l.supplier_tenant_id
       WHERE ${PUBLIC_SUPPLIER_MARKETPLACE_LISTING_SQL}
         AND ${SUPPLIER_CATALOG_PUBLIC_AVAILABILITY_SQL}
       ORDER BY l.published_at DESC NULLS LAST, l.updated_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    return (rows as Record<string, unknown>[]).map((row) => {
      const availability = resolveSupplierMarketplaceAvailability({
        availableQuantity: parseAvailableQuantity(
          row.available_quantity as string | null,
        ),
        availabilityStatus: String(
          row.availability_status,
        ) as B2bProductAvailabilityStatus,
      });
      const publicAvailability = availability.publicLabel === "limited"
        ? "limited"
        : "available";

      return {
        listingId: String(row.listing_id),
        supplierTenantId: String(row.supplier_tenant_id),
        supplierDisplayName: String(row.supplier_display_name),
        publicTitle: String(row.public_title),
        publicSubtitle: row.public_subtitle != null
          ? String(row.public_subtitle)
          : null,
        publicDescription: row.public_description != null
          ? String(row.public_description)
          : null,
        publicPrice: row.public_price != null ? String(row.public_price) : null,
        currency: String(row.currency ?? "EUR"),
        imageUrl: row.image_url != null ? String(row.image_url) : null,
        categoryLabel: row.category_label != null
          ? String(row.category_label)
          : null,
        regulatoryType: String(row.regulatory_type),
        publicAvailability,
      };
    });
  }
}

export const supplierMarketplaceListingRepository =
  new SupplierMarketplaceListingRepository();
