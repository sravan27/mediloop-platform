/**
 * Supplier marketplace publication API.
 *
 *   GET  /api/supplier/marketplace/entitlement
 *   GET  /api/supplier/marketplace/listings
 *   POST /api/supplier/marketplace/listings/from-catalog
 *   PATCH /api/supplier/marketplace/listings/:listingId
 *   POST /api/supplier/marketplace/listings/:listingId/publish
 *   POST /api/supplier/marketplace/listings/:listingId/unpublish
 *   GET  /api/supplier/marketplace/catalog/:catalogItemId/publish-guard
 */

import { Context, Router, type RouterContext } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { isSupplierMembershipRole } from "../authorization/supplierCapabilities.ts";
import {
  SupplierMarketplacePublicationService,
  supplierMarketplacePublicationService,
  type PatchSupplierMarketplaceListingBody,
} from "../services/supplierMarketplacePublicationService.ts";
import type { SupplierActor } from "../types/supplierActor.ts";

const router = new Router();

function buildSupplierActor(ctx: Context): SupplierActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;

  if (!user?.id || !active?.tenantId || !active?.membershipId) {
    return null;
  }

  const membershipRole = active.tenantRole?.toLowerCase() ?? "";
  const role = isSupplierMembershipRole(membershipRole)
    ? membershipRole
    : (user.role ?? "").toLowerCase();

  return {
    userId: user.id,
    role,
    supplierTenantId: active.tenantId,
    membershipId: active.membershipId,
  };
}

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
  console.error("[supplierMarketplaceRoutes] unexpected error:", err);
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

async function requireSupplierMembership(ctx: Context): Promise<SupplierActor | null> {
  const actor = buildSupplierActor(ctx);
  if (!actor) {
    ctx.response.status = 401;
    ctx.response.type = "json";
    ctx.response.body = { error: "Authentication required" };
    return null;
  }
  if (!isSupplierMembershipRole(actor.role)) {
    ctx.response.status = 403;
    ctx.response.type = "json";
    ctx.response.body = { error: "Supplier workspace membership required" };
    return null;
  }
  return actor;
}

export async function getSupplierMarketplaceEntitlementHandler(
  ctx: Context,
  service: SupplierMarketplacePublicationService = supplierMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = await requireSupplierMembership(ctx);
    if (!actor) return;
    const entitlements = await service.getEntitlements(actor.supplierTenantId);
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = entitlements;
  } catch (err) {
    writeError(ctx, err);
  }
}

export async function listSupplierMarketplaceListingsHandler(
  ctx: Context,
  service: SupplierMarketplacePublicationService = supplierMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = await requireSupplierMembership(ctx);
    if (!actor) return;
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

export async function createSupplierListingFromCatalogHandler(
  ctx: RouterContext<"/api/supplier/marketplace/listings/from-catalog">,
  service: SupplierMarketplacePublicationService = supplierMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = await requireSupplierMembership(ctx);
    if (!actor) return;
    const body = (await readJsonBody(ctx)) as { catalogItemId?: string };
    const catalogItemId = body.catalogItemId?.trim();
    if (!catalogItemId) {
      throw PrescriptionServiceError.badRequest(
        "missing_catalog_item_id",
        "catalogItemId is required in the request body.",
      );
    }
    const listing = await service.createFromCatalog(actor, catalogItemId);
    ctx.response.status = 201;
    ctx.response.type = "json";
    ctx.response.body = { listing };
  } catch (err) {
    writeError(ctx, err);
  }
}

export async function patchSupplierMarketplaceListingHandler(
  ctx: RouterContext<"/api/supplier/marketplace/listings/:listingId">,
  service: SupplierMarketplacePublicationService = supplierMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = await requireSupplierMembership(ctx);
    if (!actor) return;
    const body = (await readJsonBody(ctx)) as PatchSupplierMarketplaceListingBody;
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

export async function publishSupplierMarketplaceListingHandler(
  ctx: RouterContext<"/api/supplier/marketplace/listings/:listingId/publish">,
  service: SupplierMarketplacePublicationService = supplierMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = await requireSupplierMembership(ctx);
    if (!actor) return;
    const listing = await service.publishListing(actor, ctx.params.listingId ?? "");
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = { listing };
  } catch (err) {
    writeError(ctx, err);
  }
}

export async function unpublishSupplierMarketplaceListingHandler(
  ctx: RouterContext<"/api/supplier/marketplace/listings/:listingId/unpublish">,
  service: SupplierMarketplacePublicationService = supplierMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = await requireSupplierMembership(ctx);
    if (!actor) return;
    const listing = await service.unpublishListing(actor, ctx.params.listingId ?? "");
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = { listing };
  } catch (err) {
    writeError(ctx, err);
  }
}

export async function getSupplierCatalogPublishGuardHandler(
  ctx: RouterContext<"/api/supplier/marketplace/catalog/:catalogItemId/publish-guard">,
  service: SupplierMarketplacePublicationService = supplierMarketplacePublicationService,
): Promise<void> {
  try {
    const actor = await requireSupplierMembership(ctx);
    if (!actor) return;
    const guard = await service.getCatalogPublishGuard(
      actor,
      ctx.params.catalogItemId ?? "",
    );
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = guard;
  } catch (err) {
    writeError(ctx, err);
  }
}

router.get(
  "/api/supplier/marketplace/entitlement",
  getSupplierMarketplaceEntitlementHandler,
);
router.get(
  "/api/supplier/marketplace/listings",
  listSupplierMarketplaceListingsHandler,
);
router.post(
  "/api/supplier/marketplace/listings/from-catalog",
  createSupplierListingFromCatalogHandler,
);
router.patch(
  "/api/supplier/marketplace/listings/:listingId",
  patchSupplierMarketplaceListingHandler,
);
router.post(
  "/api/supplier/marketplace/listings/:listingId/publish",
  publishSupplierMarketplaceListingHandler,
);
router.post(
  "/api/supplier/marketplace/listings/:listingId/unpublish",
  unpublishSupplierMarketplaceListingHandler,
);
router.get(
  "/api/supplier/marketplace/catalog/:catalogItemId/publish-guard",
  getSupplierCatalogPublishGuardHandler,
);

export { router as supplierMarketplaceRoutes };
