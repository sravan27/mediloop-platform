/**
 * Route / ETA estimate routes.
 *
 *   GET /api/delivery/orders/:deliveryId/route-estimate
 */

import { Context, Router, RouterContext } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { isDeliveryMembershipRole } from "../authorization/deliveryCapabilities.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import {
  DeliveryOperationalService,
  deliveryOperationalService,
} from "../services/deliveryOperationalService.ts";
import {
  deliveryRouteEstimateService,
  DeliveryRouteEstimateService,
} from "../services/deliveryRouteEstimateService.ts";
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
  console.error("[deliveryRouteEstimateRoutes]", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Internal Server Error" };
}

export function createDeliveryRouteEstimateRoutes(
  estimates: DeliveryRouteEstimateService = deliveryRouteEstimateService,
  operational: DeliveryOperationalService = deliveryOperationalService,
): Router {
  const r = new Router();

  r.get(
    "/api/delivery/orders/:deliveryId/route-estimate",
    async (ctx: RouterContext<"/api/delivery/orders/:deliveryId/route-estimate">) => {
      try {
        const actor = await buildDeliveryActor(ctx, operational);
        if (!actor) {
          ctx.response.status = 403;
          ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
          return;
        }
        const force = ctx.request.url.searchParams.get("refresh") === "1";
        ctx.response.body = await estimates.getRouteEstimateForProvider(
          actor,
          ctx.params.deliveryId ?? "",
          { forceRefresh: force },
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return r;
}

export const deliveryRouteEstimateRoutes = createDeliveryRouteEstimateRoutes();
