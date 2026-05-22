/**
 * Delivery operational workspace routes (authenticated dashboard users).
 *
 *   GET  /api/delivery/orders
 *   GET  /api/delivery/orders/:deliveryId
 *   POST /api/delivery/orders/:deliveryId/assign
 *   POST /api/delivery/orders/:deliveryId/mark-in-transit
 *   POST /api/delivery/orders/:deliveryId/mark-failed
 *   POST /api/delivery/orders/:deliveryId/mark-picked-up   -> 409 scan_required
 *   POST /api/delivery/orders/:deliveryId/mark-delivered   -> 409 scan_required
 */

import { Context, Router, RouterContext } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { isDeliveryMembershipRole } from "../authorization/deliveryCapabilities.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import {
  DeliveryOperationalService,
  deliveryOperationalService,
} from "../services/deliveryOperationalService.ts";
import type {
  AssignDeliveryBody,
  MarkDeliveryFailedBody,
} from "../types/deliveryOperational.ts";
import type { DeliveryActor } from "../types/deliveryActor.ts";

const router = new Router();

function clientMeta(ctx: Context): {
  ip?: string;
  userAgent?: string;
  requestId?: string;
} {
  const forwarded = ctx.request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || ctx.request.ip || undefined;
  const userAgent = ctx.request.headers.get("user-agent") ?? undefined;
  const requestId = ctx.response.headers.get("X-Request-Id") ?? undefined;
  return { ip, userAgent, requestId };
}

async function buildDeliveryActor(
  ctx: Context,
  service: DeliveryOperationalService,
): Promise<DeliveryActor | null> {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;

  if (!user?.id || !active?.tenantId || !active?.membershipId) {
    return null;
  }

  if (!isDeliveryMembershipRole(active.tenantRole)) {
    return null;
  }

  try {
    return await service.resolveActor(
      user.id,
      user.role ?? "",
      active,
      clientMeta(ctx),
    );
  } catch (err) {
    if (err instanceof PrescriptionServiceError) throw err;
    throw err;
  }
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
  console.error("[deliveryOperationalRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readJsonBody<T>(ctx: Context): Promise<T> {
  try {
    return await ctx.request.body({ type: "json" }).value as T;
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }
}

export function listDeliveryOrdersHandler(
  service: DeliveryOperationalService = deliveryOperationalService,
) {
  return async (ctx: Context): Promise<void> => {
    try {
      const actor = await buildDeliveryActor(ctx, service);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.type = "json";
        ctx.response.body = {
          error: "Forbidden",
          code: "role_cannot_access_delivery",
        };
        return;
      }

      const sp = ctx.request.url.searchParams;
      const result = await service.list(actor, {
        queue: sp.get("queue"),
        limit: sp.get("limit"),
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function getDeliveryOrderHandler(
  service: DeliveryOperationalService = deliveryOperationalService,
) {
  return async (
    ctx: RouterContext<"/api/delivery/orders/:deliveryId">,
  ): Promise<void> => {
    try {
      const actor = await buildDeliveryActor(ctx, service);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.type = "json";
        ctx.response.body = {
          error: "Forbidden",
          code: "role_cannot_access_delivery",
        };
        return;
      }

      const detail = await service.getById(actor, ctx.params.deliveryId ?? "");
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function assignDeliveryOrderHandler(
  service: DeliveryOperationalService = deliveryOperationalService,
) {
  return async (
    ctx: RouterContext<"/api/delivery/orders/:deliveryId/assign">,
  ): Promise<void> => {
    try {
      const actor = await buildDeliveryActor(ctx, service);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.type = "json";
        ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
        return;
      }

      const body = await readJsonBody<AssignDeliveryBody>(ctx);

      const detail = await service.assign(
        actor,
        ctx.params.deliveryId ?? "",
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

export function confirmAssignmentHandler(
  service: DeliveryOperationalService = deliveryOperationalService,
) {
  return async (
    ctx: RouterContext<"/api/delivery/orders/:deliveryId/confirm-assignment">,
  ): Promise<void> => {
    try {
      const actor = await buildDeliveryActor(ctx, service);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.type = "json";
        ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
        return;
      }
      const detail = await service.confirmAssignment(
        actor,
        ctx.params.deliveryId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function markInTransitHandler(
  service: DeliveryOperationalService = deliveryOperationalService,
) {
  return async (
    ctx: RouterContext<"/api/delivery/orders/:deliveryId/mark-in-transit">,
  ): Promise<void> => {
    try {
      const actor = await buildDeliveryActor(ctx, service);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.type = "json";
        ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
        return;
      }

      const detail = await service.markInTransit(
        actor,
        ctx.params.deliveryId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function markFailedHandler(
  service: DeliveryOperationalService = deliveryOperationalService,
) {
  return async (
    ctx: RouterContext<"/api/delivery/orders/:deliveryId/mark-failed">,
  ): Promise<void> => {
    try {
      const actor = await buildDeliveryActor(ctx, service);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.type = "json";
        ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
        return;
      }

      const body = await readJsonBody<MarkDeliveryFailedBody>(ctx);
      const detail = await service.markFailed(
        actor,
        ctx.params.deliveryId ?? "",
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

export function markPickedUpBlockedHandler(
  service: DeliveryOperationalService = deliveryOperationalService,
) {
  return async (ctx: Context): Promise<void> => {
    try {
      const actor = await buildDeliveryActor(ctx, service);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.type = "json";
        ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
        return;
      }
      service.rejectScanBypass("pickup");
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function markDeliveredBlockedHandler(
  service: DeliveryOperationalService = deliveryOperationalService,
) {
  return async (ctx: Context): Promise<void> => {
    try {
      const actor = await buildDeliveryActor(ctx, service);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.type = "json";
        ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
        return;
      }
      service.rejectScanBypass("deliver");
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function createDeliveryOperationalRoutes(
  service: DeliveryOperationalService = deliveryOperationalService,
): Router {
  const r = new Router();
  r.get("/api/delivery/orders", listDeliveryOrdersHandler(service));
  r.get(
    "/api/delivery/orders/:deliveryId",
    getDeliveryOrderHandler(service),
  );
  r.post(
    "/api/delivery/orders/:deliveryId/assign",
    assignDeliveryOrderHandler(service),
  );
  r.post(
    "/api/delivery/orders/:deliveryId/confirm-assignment",
    confirmAssignmentHandler(service),
  );
  r.post(
    "/api/delivery/orders/:deliveryId/mark-in-transit",
    markInTransitHandler(service),
  );
  r.post(
    "/api/delivery/orders/:deliveryId/mark-failed",
    markFailedHandler(service),
  );
  r.post(
    "/api/delivery/orders/:deliveryId/mark-picked-up",
    markPickedUpBlockedHandler(service),
  );
  r.post(
    "/api/delivery/orders/:deliveryId/mark-delivered",
    markDeliveredBlockedHandler(service),
  );
  return r;
}

export const deliveryOperationalRoutes = createDeliveryOperationalRoutes();
