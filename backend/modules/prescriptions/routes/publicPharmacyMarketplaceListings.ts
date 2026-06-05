/**
 * Public pharmacy marketplace listings (read-only).
 *
 *   GET /api/public/pharmacy/:pharmacyTenantId/marketplace-listings
 *   GET /api/public/marketplace/listings
 *
 * Only published + public + compliance eligible listings. No Rx data exposed.
 */

import { Router } from "oak";
import {
  PharmacyMarketplaceListingRepository,
  PUBLIC_MARKETPLACE_LISTING_SQL,
} from "../repositories/pharmacyMarketplaceListingRepository.ts";
import { SupplierMarketplaceListingRepository } from "../../supplier/repositories/supplierMarketplaceListingRepository.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { MARKETPLACE_ELIGIBILITY_SQL } from "../repositories/marketplaceProductWhereClause.ts";
import { resolvePublicListingById } from "../../marketplace/services/marketplacePublicListingResolver.ts";
import { recordSupplierAnalyticsFromSnapshot } from "../../marketplace/services/marketplaceSupplierAnalyticsRecorder.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const router = new Router();
const pharmacyRepo = new PharmacyMarketplaceListingRepository();
const supplierRepo = new SupplierMarketplaceListingRepository();

function parsePagination(ctx: { request: { url: URL } }) {
  const limit = Math.min(
    Math.max(Number(ctx.request.url.searchParams.get("limit") ?? "50"), 1),
    100,
  );
  const offset = Math.max(
    Number(ctx.request.url.searchParams.get("offset") ?? "0"),
    0,
  );
  return { limit, offset };
}

function mapPharmacyPublicRow(row: Record<string, unknown>) {
  return {
    listingId: row.listing_id ? String(row.listing_id) : undefined,
    sellerType: "pharmacy" as const,
    publicTitle: String(row.public_title),
    publicSubtitle: row.public_subtitle == null
      ? null
      : String(row.public_subtitle),
    publicDescription: row.public_description == null
      ? null
      : String(row.public_description),
    publicPrice: row.public_price == null ? null : String(row.public_price),
    currency: row.currency == null ? "EUR" : String(row.currency),
    imageUrl: row.image_url == null ? null : String(row.image_url),
    categoryLabel: row.category_label == null
      ? null
      : String(row.category_label),
    regulatoryType: String(row.regulatory_type),
    pharmacyDisplayName: row.pharmacy_display_name == null
      ? undefined
      : String(row.pharmacy_display_name),
    pharmacyTenantId: row.pharmacy_tenant_id == null
      ? undefined
      : String(row.pharmacy_tenant_id),
    supplierDisplayName: undefined,
    supplierTenantId: undefined,
  };
}

function mapSupplierPublicItem(
  item: Awaited<
    ReturnType<SupplierMarketplaceListingRepository["listPublicPublishedListings"]>
  >[number],
) {
  return {
    listingId: item.listingId,
    sellerType: "supplier" as const,
    publicTitle: item.publicTitle,
    publicSubtitle: item.publicSubtitle,
    publicDescription: item.publicDescription,
    publicPrice: item.publicPrice,
    currency: item.currency,
    imageUrl: item.imageUrl,
    categoryLabel: item.categoryLabel,
    regulatoryType: item.regulatoryType,
    publicAvailability: item.publicAvailability,
    pharmacyDisplayName: undefined,
    pharmacyTenantId: undefined,
    supplierDisplayName: item.supplierDisplayName,
    supplierTenantId: item.supplierTenantId,
  };
}

router.get("/api/public/marketplace/listings/:listingId", async (ctx) => {
  const listingId = ctx.params.listingId?.trim() ?? "";
  if (!UUID_RE.test(listingId)) {
    ctx.response.status = 400;
    ctx.response.type = "json";
    ctx.response.body = { error: "Invalid listingId" };
    return;
  }

  const snapshot = await resolvePublicListingById(listingId);
  if (!snapshot) {
    ctx.response.status = 404;
    ctx.response.type = "json";
    ctx.response.body = { error: "Listing not found" };
    return;
  }

  recordSupplierAnalyticsFromSnapshot(snapshot, "listing_viewed");

  const item = snapshot.sellerType === "supplier"
    ? {
      listingId: snapshot.listingId,
      sellerType: "supplier" as const,
      publicTitle: snapshot.metadata.publicTitle,
      publicPrice: snapshot.unitPriceAmount == null
        ? null
        : String((snapshot.unitPriceAmount / 100).toFixed(2)),
      currency: snapshot.currency,
      imageUrl: snapshot.metadata.imageUrl,
      categoryLabel: snapshot.metadata.categoryLabel,
      regulatoryType: "parapharmacy",
      publicAvailability: snapshot.publicAvailability,
      supplierTenantId: snapshot.sellerTenantId,
    }
    : {
      listingId: snapshot.listingId,
      sellerType: "pharmacy" as const,
      publicTitle: snapshot.metadata.publicTitle,
      publicPrice: snapshot.unitPriceAmount == null
        ? null
        : String((snapshot.unitPriceAmount / 100).toFixed(2)),
      currency: snapshot.currency,
      imageUrl: snapshot.metadata.imageUrl,
      categoryLabel: snapshot.metadata.categoryLabel,
      regulatoryType: "parapharmacy",
      pharmacyTenantId: snapshot.sellerTenantId,
    };

  ctx.response.status = 200;
  ctx.response.type = "json";
  ctx.response.body = { item };
});

router.get("/api/public/marketplace/listings", async (ctx) => {
  const { limit, offset } = parsePagination(ctx);
  const [pharmacyItems, supplierItems] = await Promise.all([
    pharmacyRepo.listPublicPublishedListings({ limit, offset }),
    supplierRepo.listPublicPublishedListings({ limit, offset }),
  ]);
  const items = [
    ...pharmacyItems.map((row) =>
      mapPharmacyPublicRow({
        listing_id: row.listingId,
        public_title: row.publicTitle,
        public_subtitle: row.publicSubtitle,
        public_description: row.publicDescription,
        public_price: row.publicPrice,
        currency: row.currency,
        image_url: row.imageUrl,
        category_label: row.categoryLabel,
        regulatory_type: row.regulatoryType,
        pharmacy_display_name: row.pharmacyDisplayName,
        pharmacy_tenant_id: row.pharmacyTenantId,
      })
    ),
    ...supplierItems.map(mapSupplierPublicItem),
  ];
  ctx.response.status = 200;
  ctx.response.type = "json";
  ctx.response.body = { items, total: items.length };
});

router.get(
  "/api/public/pharmacy/:pharmacyTenantId/marketplace-listings",
  async (ctx) => {
    const pharmacyTenantId = ctx.params.pharmacyTenantId?.trim() ?? "";
    if (!UUID_RE.test(pharmacyTenantId)) {
      ctx.response.status = 400;
      ctx.response.type = "json";
      ctx.response.body = { error: "Invalid pharmacyTenantId" };
      return;
    }

    const { limit, offset } = parsePagination(ctx);

    const { rows } = await postgresService.query(
      `SELECT
         l.id::text AS listing_id,
         l.pharmacy_tenant_id::text,
         COALESCE(t.name, 'Pharmacy') AS pharmacy_display_name,
         l.public_title,
         l.public_subtitle,
         l.public_description,
         l.public_price::text AS public_price,
         l.currency,
         l.image_url,
         l.category_label,
         l.regulatory_type
       FROM pharmacy_marketplace_listings l
       JOIN pharmacy_stock_items si ON si.id = l.stock_item_id
       LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
       LEFT JOIN tenants t ON t.id = l.pharmacy_tenant_id
       WHERE l.pharmacy_tenant_id = $1
         AND ${PUBLIC_MARKETPLACE_LISTING_SQL}
         AND ${MARKETPLACE_ELIGIBILITY_SQL}
       ORDER BY l.published_at DESC NULLS LAST, l.updated_at DESC
       LIMIT $2 OFFSET $3`,
      [pharmacyTenantId, limit, offset],
    );

    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = {
      items: rows.map((row) => mapPharmacyPublicRow(row as Record<string, unknown>)),
      total: rows.length,
    };
  },
);

export { router as publicPharmacyMarketplaceListingsRoutes };
