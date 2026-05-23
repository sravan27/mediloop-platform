/**
 * Live GPS tracking routes (polling foundation; WebSocket fan-out deferred).
 *
 *   POST /api/delivery/orders/:deliveryId/location
 *   GET  /api/delivery/orders/:deliveryId/location/latest
 *   GET  /api/delivery/orders/:deliveryId/location/history
 */

import { Context, Router, RouterContext } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { isDeliveryMembershipRole } from "../authorization/deliveryCapabilities.ts";
import { deliveryLocationRateLimiter } from "../../../shared/middleware/rateLimitMiddleware.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import {
  DeliveryOperationalService,
  deliveryOperationalService,
} from "../services/deliveryOperationalService.ts";
import {
  deliveryLocationTrackingService,
  DeliveryLocationTrackingService,
} from "../services/deliveryLocationTrackingService.ts";
import type { PostDeliveryLocationBody } from "../types/deliveryLocationTracking.ts";
import type { DeliveryActor } from "../types/deliveryActor.ts";

function clientMeta(ctx: Context) {
  const forwarded = ctx.request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || ctx.request.ip || undefined;
  return {
    ip,
    userAgent: ctx.request.headers.get("user-agent") ?? undefined,
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function buildDeliveryActor(
  ctx: Context,
  operational: DeliveryOperationalService,
): Promise<DeliveryActor | null> {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;
  if (!user?.id || !active?.tenantId || !active?.membershipId) return null;
  if (!isDeliveryMembershipRole(active.tenantRole)) return null;
  try {
    return await operational.resolveActor(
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
    };
    return;
  }
  console.error("[deliveryLocationRoutes]", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Internal Server Error" };
}

async function readJson<T>(ctx: Context): Promise<T> {
  try {
    return await ctx.request.body({ type: "json" }).value as T;
  } catch {
    throw PrescriptionServiceError.badRequest("invalid_json", "Invalid JSON body.");
  }
}

export function createDeliveryLocationRoutes(
  tracking: DeliveryLocationTrackingService = deliveryLocationTrackingService,
  operational: DeliveryOperationalService = deliveryOperationalService,
): Router {
  const r = new Router();

  r.post(
    "/api/delivery/orders/:deliveryId/location",
    deliveryLocationRateLimiter,
    async (ctx) => {
      try {
        const actor = await buildDeliveryActor(ctx, operational);
        if (!actor) {
          ctx.response.status = 403;
          ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
          return;
        }
        const body = await readJson<PostDeliveryLocationBody>(ctx);
        ctx.response.body = await tracking.postCourierLocation(
          actor,
          ctx.params.deliveryId ?? "",
          body,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  r.get(
    "/api/delivery/orders/:deliveryId/location/latest",
    async (ctx: RouterContext<"/api/delivery/orders/:deliveryId/location/latest">) => {
      try {
        const actor = await buildDeliveryActor(ctx, operational);
        if (!actor) {
          ctx.response.status = 403;
          ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
          return;
        }
        ctx.response.body = await tracking.getLatestForProvider(
          actor,
          ctx.params.deliveryId ?? "",
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  r.get(
    "/api/delivery/orders/:deliveryId/location/history",
    async (ctx: RouterContext<"/api/delivery/orders/:deliveryId/location/history">) => {
      try {
        const actor = await buildDeliveryActor(ctx, operational);
        if (!actor) {
          ctx.response.status = 403;
          ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
          return;
        }
        const raw = ctx.request.url.searchParams.get("limit");
        const limit = raw ? Number.parseInt(raw, 10) : 20;
        ctx.response.body = await tracking.getHistoryForProvider(
          actor,
          ctx.params.deliveryId ?? "",
          Number.isFinite(limit) ? limit : 20,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return r;
}

export const deliveryLocationRoutes = createDeliveryLocationRoutes();
