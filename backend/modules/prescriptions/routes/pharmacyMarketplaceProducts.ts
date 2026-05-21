/**
 * Pharmacy marketplace products — sellable listings from stock (Phase C).
 *
 *   GET /api/pharmacy/marketplace-products
 *   GET /api/pharmacy/marketplace-products/facets
 *   POST /api/pharmacy/marketplace-products/:stockItemId/publish
 *   GET /api/pharmacy/marketplace-products/:stockItemId
 *   PUT /api/pharmacy/marketplace-products/:stockItemId
 */

import { Context, Router, type RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import { buildPrescriptionActor } from "./buildPrescriptionActor.ts";
import type { UpsertPharmacyMarketplaceListingBody } from "../types/pharmacyMarketplaceProduct.ts";
import {
  PharmacyMarketplaceProductService,
  pharmacyMarketplaceProductService,
} from "../services/pharmacyMarketplaceProductService.ts";

const PHARMACY_ROLES = ["pharmacist", "pharmacy_owner"];
const router = new Router();
const pharmacyGuard = requireRole(PHARMACY_ROLES);

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
    return;
  }
  console.error("[pharmacyMarketplaceProductsRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readJsonBody(ctx: Context): Promise<unknown> {
  const contentLength = ctx.request.headers.get("content-length") ?? "0";
  const contentType = ctx.request.headers.get("content-type") ?? "";
  if (contentLength === "0" || !contentType.includes("json")) {
    return {};
  }
  try {
    return await ctx.request.body({ type: "json" }).value;
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }
}

function queryFromUrl(ctx: Context): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of ctx.request.url.searchParams.entries()) {
    out[k] = v;
  }
  return out;
}

export function listMarketplaceFacetsHandler(
  service: PharmacyMarketplaceProductService = pharmacyMarketplaceProductService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const facets = await service.getFacets(actor, queryFromUrl(ctx));
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = facets;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function publishMarketplaceProductHandler(
  service: PharmacyMarketplaceProductService = pharmacyMarketplaceProductService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/marketplace-products/:stockItemId/publish">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const item = await service.publishFromStock(
        actor,
        ctx.params.stockItemId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = item;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function listMarketplaceProductsHandler(
  service: PharmacyMarketplaceProductService = pharmacyMarketplaceProductService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const q = queryFromUrl(ctx);
      const result = await service.list(actor, q);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function getMarketplaceProductHandler(
  service: PharmacyMarketplaceProductService = pharmacyMarketplaceProductService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/marketplace-products/:stockItemId">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const stockItemId = ctx.params.stockItemId ?? "";
      const item = await service.getByStockItemId(actor, stockItemId);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = item;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function upsertMarketplaceProductHandler(
  service: PharmacyMarketplaceProductService = pharmacyMarketplaceProductService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/marketplace-products/:stockItemId">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const stockItemId = ctx.params.stockItemId ?? "";
      const raw = await readJsonBody(ctx);
      const body = raw as UpsertPharmacyMarketplaceListingBody;
      const item = await service.upsert(actor, stockItemId, body);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = item;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/pharmacy/marketplace-products/facets",
  pharmacyGuard,
  listMarketplaceFacetsHandler(),
);

router.get(
  "/api/pharmacy/marketplace-products",
  pharmacyGuard,
  listMarketplaceProductsHandler(),
);

router.post(
  "/api/pharmacy/marketplace-products/:stockItemId/publish",
  pharmacyGuard,
  publishMarketplaceProductHandler(),
);

router.get(
  "/api/pharmacy/marketplace-products/:stockItemId",
  pharmacyGuard,
  getMarketplaceProductHandler(),
);

router.put(
  "/api/pharmacy/marketplace-products/:stockItemId",
  pharmacyGuard,
  upsertMarketplaceProductHandler(),
);

export { router as pharmacyMarketplaceProductsRoutes };
