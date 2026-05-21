/**
 * Public pharmacy marketplace listings (read-only, Phase C prep).
 *
 *   GET /api/public/pharmacy/:pharmacyTenantId/marketplace-listings
 *
 * Returns only listings with is_publicly_visible = true. No auth required;
 * tenant id scopes data (future: slug-based lookup).
 */

import { Router } from "oak";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { MARKETPLACE_ELIGIBILITY_SQL } from "../repositories/marketplaceProductWhereClause.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const router = new Router();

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

    const limit = Math.min(
      Math.max(Number(ctx.request.url.searchParams.get("limit") ?? "50"), 1),
      100,
    );
    const offset = Math.max(
      Number(ctx.request.url.searchParams.get("offset") ?? "0"),
      0,
    );

    const { rows } = await postgresService.query(
      `SELECT
         l.public_title,
         l.public_subtitle,
         l.public_description,
         l.public_price::text AS public_price,
         l.image_url,
         l.category_label,
         l.regulatory_type,
         si.medication_code,
         si.medication_code_system
       FROM pharmacy_marketplace_listings l
       JOIN pharmacy_stock_items si ON si.id = l.stock_item_id
       LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
       WHERE l.pharmacy_tenant_id = $1
         AND l.is_publicly_visible = true
         AND ${MARKETPLACE_ELIGIBILITY_SQL}
       ORDER BY l.updated_at DESC
       LIMIT $2 OFFSET $3`,
      [pharmacyTenantId, limit, offset],
    );

    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = {
      items: rows.map((row) => {
        const r = row as Record<string, unknown>;
        return {
          publicTitle: String(r.public_title),
          publicSubtitle: r.public_subtitle == null
            ? null
            : String(r.public_subtitle),
          publicDescription: r.public_description == null
            ? null
            : String(r.public_description),
          publicPrice: r.public_price == null ? null : String(r.public_price),
          imageUrl: r.image_url == null ? null : String(r.image_url),
          categoryLabel: r.category_label == null
            ? null
            : String(r.category_label),
          regulatoryType: String(r.regulatory_type),
          medicationCode: String(r.medication_code),
          medicationCodeSystem: String(r.medication_code_system),
        };
      }),
      total: rows.length,
    };
  },
);

export { router as publicPharmacyMarketplaceListingsRoutes };
