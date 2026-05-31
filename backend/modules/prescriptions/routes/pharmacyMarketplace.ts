/**
 * Pharmacy marketplace publication API (entitlement + lifecycle).
 *
 *   GET  /api/pharmacy/marketplace/entitlement
 *   GET  /api/pharmacy/marketplace/listings
 *   POST /api/pharmacy/marketplace/listings/from-stock
 *   PATCH /api/pharmacy/marketplace/listings/:listingId
 *   POST /api/pharmacy/marketplace/listings/:listingId/publish
 *   POST /api/pharmacy/marketplace/listings/:listingId/unpublish
 *   GET  /api/pharmacy/marketplace/stock/:stockItemId/publish-guard
 */

import { Context, Router, type RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import { buildPrescriptionActor } from "./buildPrescriptionActor.ts";
import {
  PharmacyMarketplacePublicationService,
  pharmacyMarketplacePublicationService,
  type PatchMarketplaceListingBody,
} from "../services/pharmacyMarketplacePublicationService.ts";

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
    };
    return;
  }
  console.error("[pharmacyMarketplaceRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

async function readJsonBody(ctx: Context): Promise<unknown> {
  const contentLength = ctx.request.headers.get("content-length") ?? "0";
  const contentType = ctx.request.headers.get("content-type") ?? "";
  if (contentLength === "0" || !contentType.includes("json")) return {};
  return await ctx.request.body({ type: "json" }).value;
}

export async function getMarketplaceEntitlementHandler(
  ctx: Context,
  service: PharmacyMarketplacePublicationService = pharmacyMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    const entitlements = await service.getEntitlements(actor.tenantId);
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = entitlements;
  } catch (err) {
    writeError(ctx, err);
  }
}

export async function listMarketplaceListingsHandler(
  ctx: Context,
  service: PharmacyMarketplacePublicationService = pharmacyMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    const url = ctx.request.url.searchParams;
    const result = await service.listListings(actor, {
      limit: Number(url.get("limit") ?? "100"),
      offset: Number(url.get("offset") ?? "0"),
      status: url.get("status"),
    });
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = result;
  } catch (err) {
    writeError(ctx, err);
  }
}

export async function createListingFromStockHandler(
  ctx: RouterContext<"/api/pharmacy/marketplace/listings/from-stock">,
  service: PharmacyMarketplacePublicationService = pharmacyMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    const body = (await readJsonBody(ctx)) as { stockItemId?: string };
    const stockItemId = body.stockItemId?.trim();
    if (!stockItemId) {
      throw PrescriptionServiceError.badRequest(
        "missing_stock_item_id",
        "stockItemId is required in the request body.",
      );
    }
    const listing = await service.createFromStock(actor, stockItemId);
    ctx.response.status = 201;
    ctx.response.type = "json";
    ctx.response.body = { listing };
  } catch (err) {
    writeError(ctx, err);
  }
}

export async function patchMarketplaceListingHandler(
  ctx: RouterContext<"/api/pharmacy/marketplace/listings/:listingId">,
  service: PharmacyMarketplacePublicationService = pharmacyMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    const body = (await readJsonBody(ctx)) as PatchMarketplaceListingBody;
    const listing = await service.patchListing(
      actor,
      ctx.params.listingId ?? "",
      body,
    );
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = { listing };
  } catch (err) {
    writeError(ctx, err);
  }
}

export async function publishMarketplaceListingHandler(
  ctx: RouterContext<"/api/pharmacy/marketplace/listings/:listingId/publish">,
  service: PharmacyMarketplacePublicationService = pharmacyMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    const listing = await service.publishListing(actor, ctx.params.listingId ?? "");
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = { listing };
  } catch (err) {
    writeError(ctx, err);
  }
}

export async function unpublishMarketplaceListingHandler(
  ctx: RouterContext<"/api/pharmacy/marketplace/listings/:listingId/unpublish">,
  service: PharmacyMarketplacePublicationService = pharmacyMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    const listing = await service.unpublishListing(actor, ctx.params.listingId ?? "");
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = { listing };
  } catch (err) {
    writeError(ctx, err);
  }
}

export async function getStockPublishGuardHandler(
  ctx: RouterContext<"/api/pharmacy/marketplace/stock/:stockItemId/publish-guard">,
  service: PharmacyMarketplacePublicationService = pharmacyMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    const guard = await service.getStockPublishGuard(
      actor,
      ctx.params.stockItemId ?? "",
    );
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = guard;
  } catch (err) {
    writeError(ctx, err);
  }
}

router.get(
  "/api/pharmacy/marketplace/entitlement",
  pharmacyGuard,
  (ctx) => getMarketplaceEntitlementHandler(ctx),
);
router.get(
  "/api/pharmacy/marketplace/listings",
  pharmacyGuard,
  (ctx) => listMarketplaceListingsHandler(ctx),
);
router.post(
  "/api/pharmacy/marketplace/listings/from-stock",
  pharmacyGuard,
  (ctx) => createListingFromStockHandler(ctx),
);
router.patch(
  "/api/pharmacy/marketplace/listings/:listingId",
  pharmacyGuard,
  (ctx) => patchMarketplaceListingHandler(ctx),
);
router.post(
  "/api/pharmacy/marketplace/listings/:listingId/publish",
  pharmacyGuard,
  (ctx) => publishMarketplaceListingHandler(ctx),
);
router.post(
  "/api/pharmacy/marketplace/listings/:listingId/unpublish",
  pharmacyGuard,
  (ctx) => unpublishMarketplaceListingHandler(ctx),
);
router.get(
  "/api/pharmacy/marketplace/stock/:stockItemId/publish-guard",
  pharmacyGuard,
  (ctx) => getStockPublishGuardHandler(ctx),
);

export { router as pharmacyMarketplaceRoutes };
