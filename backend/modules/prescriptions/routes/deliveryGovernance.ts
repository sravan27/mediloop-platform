/**
 * Delivery governance routes — workspace profile, policy, courier roster.
 */

import { Context, Router, RouterContext } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { isDeliveryMembershipRole } from "../authorization/deliveryCapabilities.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import {
  DeliveryGovernanceService,
  deliveryGovernanceService,
} from "../services/deliveryGovernanceService.ts";
import {
  DeliveryOperationalService,
  deliveryOperationalService,
} from "../services/deliveryOperationalService.ts";
import type {
  AddDeliveryCourierBody,
  UpdateDeliveryCourierBody,
} from "../types/deliveryGovernance.ts";
import type { CourierDeliveryScanBody } from "../types/deliveryOperational.ts";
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

async function buildActor(
  ctx: Context,
  op: DeliveryOperationalService = deliveryOperationalService,
): Promise<DeliveryActor | null> {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;
  if (!user?.id || !active?.tenantId || !isDeliveryMembershipRole(active.tenantRole)) {
    return null;
  }
  try {
    return await op.resolveActor(user.id, user.role ?? "", active, clientMeta(ctx));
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
  console.error("[deliveryGovernanceRoutes]", err);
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

export function createDeliveryGovernanceRoutes(
  governance: DeliveryGovernanceService = deliveryGovernanceService,
  operational: DeliveryOperationalService = deliveryOperationalService,
): Router {
  const r = new Router();

  r.get("/api/delivery/workspace", async (ctx) => {
    try {
      const actor = await buildActor(ctx, operational);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.body = { error: "Forbidden", code: "role_cannot_access_delivery" };
        return;
      }
      ctx.response.body = await governance.getWorkspaceProfile(actor);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  r.post("/api/delivery/workspace/policy/acknowledge", async (ctx) => {
    try {
      const actor = await buildActor(ctx, operational);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.body = { error: "Forbidden" };
        return;
      }
      ctx.response.body = await governance.acknowledgePolicy(actor);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  r.get("/api/delivery/drivers", async (ctx) => {
    try {
      const actor = await buildActor(ctx, operational);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.body = { error: "Forbidden" };
        return;
      }
      ctx.response.body = { items: await governance.listCouriers(actor) };
    } catch (err) {
      writeError(ctx, err);
    }
  });

  r.post("/api/delivery/drivers", async (ctx) => {
    try {
      const actor = await buildActor(ctx, operational);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.body = { error: "Forbidden" };
        return;
      }
      const body = await readJson<AddDeliveryCourierBody>(ctx);
      ctx.response.body = await governance.addCourier(actor, body);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  r.patch(
    "/api/delivery/drivers/:userId",
    async (ctx: RouterContext<"/api/delivery/drivers/:userId">) => {
      try {
        const actor = await buildActor(ctx, operational);
        if (!actor) {
          ctx.response.status = 403;
          ctx.response.body = { error: "Forbidden" };
          return;
        }
        const body = await readJson<UpdateDeliveryCourierBody>(ctx);
        ctx.response.body = await governance.updateCourier(
          actor,
          ctx.params.userId ?? "",
          body,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  r.post("/api/delivery/couriers/me/handling-acknowledge", async (ctx) => {
    try {
      const actor = await buildActor(ctx, operational);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.body = { error: "Forbidden" };
        return;
      }
      await governance.acknowledgeCourierHandling(actor);
      ctx.response.status = 204;
    } catch (err) {
      writeError(ctx, err);
    }
  });

  r.post("/api/delivery/scan/courier", async (ctx) => {
    try {
      const actor = await buildActor(ctx, operational);
      if (!actor) {
        ctx.response.status = 403;
        ctx.response.body = { error: "Forbidden" };
        return;
      }
      const body = await readJson<CourierDeliveryScanBody>(ctx);
      ctx.response.body = await operational.scanAsCourier(actor, body);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  return r;
}

export const deliveryGovernanceRoutes = createDeliveryGovernanceRoutes();
