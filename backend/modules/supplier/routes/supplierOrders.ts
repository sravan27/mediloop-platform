/**
 * Supplier B2B order read routes — Track A P1 (sanitized, read-only).
 */

import { Context, Router, RouterContext } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { isSupplierMembershipRole } from "../authorization/supplierCapabilities.ts";
import {
  SupplierOrderFulfillmentService,
  supplierOrderFulfillmentService,
} from "../services/supplierOrderFulfillmentService.ts";
import {
  SupplierOrderViewService,
  supplierOrderViewService,
} from "../services/supplierOrderViewService.ts";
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
  console.error("[supplierOrdersRoutes] unexpected error:", err);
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
      detail: "Active workspace must be a supplier membership (supplier_admin or supplier_staff).",
    };
    return false;
  }
  return true;
}

export function listSupplierOrdersHandler(
  service: SupplierOrderViewService = supplierOrderViewService,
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
      const result = await service.listOrders(actor, {
        status: sp.get("status"),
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

export function getSupplierOrderHandler(
  service: SupplierOrderViewService = supplierOrderViewService,
) {
  return async (
    ctx: RouterContext<"/api/supplier/orders/:orderId">,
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
      const detail = await service.getOrder(actor, ctx.params.orderId ?? "");
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function acknowledgeSupplierOrderHandler(
  service: SupplierOrderFulfillmentService = supplierOrderFulfillmentService,
) {
  return async (
    ctx: RouterContext<"/api/supplier/orders/:orderId/acknowledge">,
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
      const detail = await service.acknowledgeOrder(
        actor,
        ctx.params.orderId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function shipSupplierOrderHandler(
  service: SupplierOrderFulfillmentService = supplierOrderFulfillmentService,
) {
  return async (
    ctx: RouterContext<"/api/supplier/orders/:orderId/ship">,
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
      let body: { carrier?: string; trackingNumber?: string } = {};
      if (ctx.request.hasBody) {
        body = await ctx.request.body({ type: "json" }).value;
      }
      const detail = await service.shipOrder(
        actor,
        ctx.params.orderId ?? "",
        {
          carrier: body.carrier,
          trackingNumber: body.trackingNumber,
        },
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function cancelSupplierOrderHandler(
  service: SupplierOrderFulfillmentService = supplierOrderFulfillmentService,
) {
  return async (
    ctx: RouterContext<"/api/supplier/orders/:orderId/cancel">,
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
      const detail = await service.cancelOrder(
        actor,
        ctx.params.orderId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get("/api/supplier/orders", listSupplierOrdersHandler());
router.get(
  "/api/supplier/orders/:orderId",
  getSupplierOrderHandler(),
);
router.post(
  "/api/supplier/orders/:orderId/acknowledge",
  acknowledgeSupplierOrderHandler(),
);
router.post(
  "/api/supplier/orders/:orderId/ship",
  shipSupplierOrderHandler(),
);
router.post(
  "/api/supplier/orders/:orderId/cancel",
  cancelSupplierOrderHandler(),
);

export const supplierOrdersRoutes = router;
