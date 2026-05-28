/**
 * Supplier B2B catalogue routes — Track A P4.
 */

import { Context, Router, RouterContext } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { isSupplierMembershipRole } from "../authorization/supplierCapabilities.ts";
import {
  SupplierCatalogService,
  supplierCatalogService,
} from "../services/supplierCatalogService.ts";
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
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
    return;
  }
  console.error("[supplierProductsRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function requireSupplierMembership(ctx: Context): Promise<boolean> {
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;
  if (!active?.tenantRole || !isSupplierMembershipRole(active.tenantRole)) {
    ctx.response.status = 403;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Forbidden",
      code: "role_cannot_access_supplier",
      detail:
        "Active workspace must be a supplier membership (supplier_admin or supplier_staff).",
    };
    return false;
  }
  return true;
}

export function listSupplierProductsHandler(
  service: SupplierCatalogService = supplierCatalogService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildSupplierActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    if (!(await requireSupplierMembership(ctx))) return;

    try {
      const sp = ctx.request.url.searchParams;
      const result = await service.listProducts(actor, {
        status: sp.get("status"),
        availabilityStatus: sp.get("availabilityStatus"),
        limit: sp.get("limit"),
        offset: sp.get("offset"),
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function getSupplierProductHandler(
  service: SupplierCatalogService = supplierCatalogService,
) {
  return async (
    ctx: RouterContext<"/api/supplier/products/:productId">,
  ): Promise<void> => {
    const actor = buildSupplierActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    if (!(await requireSupplierMembership(ctx))) return;

    try {
      const detail = await service.getProduct(
        actor,
        ctx.params.productId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function createSupplierProductHandler(
  service: SupplierCatalogService = supplierCatalogService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildSupplierActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    if (!(await requireSupplierMembership(ctx))) return;

    try {
      const body = await ctx.request.body({ type: "json" }).value;
      const detail = await service.createProduct(actor, body);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function patchSupplierProductHandler(
  service: SupplierCatalogService = supplierCatalogService,
) {
  return async (
    ctx: RouterContext<"/api/supplier/products/:productId">,
  ): Promise<void> => {
    const actor = buildSupplierActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    if (!(await requireSupplierMembership(ctx))) return;

    try {
      const body = await ctx.request.body({ type: "json" }).value;
      const detail = await service.updateProduct(
        actor,
        ctx.params.productId ?? "",
        body,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get("/api/supplier/products", listSupplierProductsHandler());
router.post("/api/supplier/products", createSupplierProductHandler());
router.get(
  "/api/supplier/products/:productId",
  getSupplierProductHandler(),
);
router.patch(
  "/api/supplier/products/:productId",
  patchSupplierProductHandler(),
);

export function activateSupplierProductHandler(
  service: SupplierCatalogService = supplierCatalogService,
) {
  return async (
    ctx: RouterContext<"/api/supplier/products/:productId/activate">,
  ): Promise<void> => {
    const actor = buildSupplierActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    if (!(await requireSupplierMembership(ctx))) return;
    try {
      const detail = await service.activateProduct(
        actor,
        ctx.params.productId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function deactivateSupplierProductHandler(
  service: SupplierCatalogService = supplierCatalogService,
) {
  return async (
    ctx: RouterContext<"/api/supplier/products/:productId/deactivate">,
  ): Promise<void> => {
    const actor = buildSupplierActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    if (!(await requireSupplierMembership(ctx))) return;
    try {
      const detail = await service.deactivateProduct(
        actor,
        ctx.params.productId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.post(
  "/api/supplier/products/:productId/activate",
  activateSupplierProductHandler(),
);
router.post(
  "/api/supplier/products/:productId/deactivate",
  deactivateSupplierProductHandler(),
);

export const supplierProductsRoutes = router;
