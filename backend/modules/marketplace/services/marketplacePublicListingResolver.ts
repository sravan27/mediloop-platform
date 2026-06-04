/**
 * Resolve a public marketplace listing by id (pharmacy or supplier overlay).
 * Used for cart add/merge — never trust client-supplied price or seller.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { PUBLIC_MARKETPLACE_LISTING_SQL } from "../../prescriptions/repositories/pharmacyMarketplaceListingRepository.ts";
import { MARKETPLACE_ELIGIBILITY_SQL } from "../../prescriptions/repositories/marketplaceProductWhereClause.ts";
import { PUBLIC_SUPPLIER_MARKETPLACE_LISTING_SQL } from "../../supplier/repositories/supplierMarketplaceListingRepository.ts";
import {
  parseAvailableQuantity,
  resolveSupplierMarketplaceAvailability,
  SUPPLIER_CATALOG_PUBLIC_AVAILABILITY_SQL,
  type PublicSupplierAvailabilityLabel,
} from "../../supplier/services/supplierMarketplaceAvailability.ts";
import type { B2bProductAvailabilityStatus } from "../../supplier/types/b2bSupplierProduct.ts";

export type PublicListingSnapshot = {
  listingId: string;
  sellerType: "pharmacy" | "supplier";
  sellerTenantId: string;
  productId: string | null;
  unitPriceAmount: number | null;
  currency: string;
  /** Safe public label for supplier listings only. */
  publicAvailability?: PublicSupplierAvailabilityLabel;
  /** Known supplier stock cap; null when quantity unknown. */
  maxPurchasableQuantity?: number | null;
  metadata: {
    publicTitle: string;
    imageUrl: string | null;
    categoryLabel: string | null;
    sellerType: "pharmacy" | "supplier";
  };
};

function parsePriceToCents(raw: string | null | undefined): number | null {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export async function resolvePublicListingById(
  listingId: string,
): Promise<PublicListingSnapshot | null> {
  const pharmacy = await postgresService.query(
    `SELECT
       l.id::text AS listing_id,
       l.pharmacy_tenant_id::text AS seller_tenant_id,
       l.medication_catalog_id::text AS product_id,
       l.public_price::text AS public_price,
       l.currency,
       l.public_title,
       l.image_url,
       l.category_label
     FROM pharmacy_marketplace_listings l
     JOIN pharmacy_stock_items si ON si.id = l.stock_item_id
     LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
     WHERE l.id = $1::uuid
       AND ${PUBLIC_MARKETPLACE_LISTING_SQL}
       AND ${MARKETPLACE_ELIGIBILITY_SQL}
     LIMIT 1`,
    [listingId],
  );

  if (pharmacy.rows.length) {
    const row = pharmacy.rows[0] as Record<string, unknown>;
    return {
      listingId: String(row.listing_id),
      sellerType: "pharmacy",
      sellerTenantId: String(row.seller_tenant_id),
      productId: row.product_id == null ? null : String(row.product_id),
      unitPriceAmount: parsePriceToCents(
        row.public_price == null ? null : String(row.public_price),
      ),
      currency: String(row.currency ?? "EUR"),
      metadata: {
        publicTitle: String(row.public_title),
        imageUrl: row.image_url == null ? null : String(row.image_url),
        categoryLabel: row.category_label == null
          ? null
          : String(row.category_label),
        sellerType: "pharmacy",
      },
    };
  }

  const supplier = await postgresService.query(
    `SELECT
       l.id::text AS listing_id,
       l.supplier_tenant_id::text AS seller_tenant_id,
       l.supplier_catalog_item_id::text AS product_id,
       l.public_price_cents,
       l.currency,
       l.title,
       l.images_json,
       l.category,
       p.available_quantity::text AS available_quantity,
       p.availability_status
     FROM supplier_marketplace_listings l
     JOIN b2b_supplier_products p ON p.id = l.supplier_catalog_item_id
     WHERE l.id = $1::uuid
       AND ${PUBLIC_SUPPLIER_MARKETPLACE_LISTING_SQL}
       AND ${SUPPLIER_CATALOG_PUBLIC_AVAILABILITY_SQL}
     LIMIT 1`,
    [listingId],
  );

  if (!supplier.rows.length) return null;

  const row = supplier.rows[0] as Record<string, unknown>;
  const availability = resolveSupplierMarketplaceAvailability({
    availableQuantity: parseAvailableQuantity(
      row.available_quantity as string | null,
    ),
    availabilityStatus: String(
      row.availability_status,
    ) as B2bProductAvailabilityStatus,
  });

  if (!availability.isPubliclyAvailable) return null;

  let imageUrl: string | null = null;
  if (row.images_json && typeof row.images_json === "object") {
    const images = row.images_json as { url?: string }[] | { url?: string };
    if (Array.isArray(images) && images[0]?.url) {
      imageUrl = String(images[0].url);
    } else if (!Array.isArray(images) && images.url) {
      imageUrl = String(images.url);
    }
  }

  return {
    listingId: String(row.listing_id),
    sellerType: "supplier",
    sellerTenantId: String(row.seller_tenant_id),
    productId: row.product_id == null ? null : String(row.product_id),
    unitPriceAmount: row.public_price_cents == null
      ? null
      : Number(row.public_price_cents),
    currency: String(row.currency ?? "EUR"),
    publicAvailability: availability.publicLabel,
    maxPurchasableQuantity: availability.maxPurchasableQuantity,
    metadata: {
      publicTitle: String(row.title),
      imageUrl,
      categoryLabel: row.category == null ? null : String(row.category),
      sellerType: "supplier",
    },
  };
}
