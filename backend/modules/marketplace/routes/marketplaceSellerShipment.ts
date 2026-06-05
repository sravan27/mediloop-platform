/**
 * PR-11 — Seller shipment routes.
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { buildMarketplaceSellerActor } from "./buildMarketplaceSellerActor.ts";
import {
  marketplaceShipmentService,
  MarketplaceShipmentService,
} from "../services/marketplaceShipmentService.ts";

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
  console.error("[marketplaceSellerShipmentRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function requireSellerActor(ctx: Context) {
  const actor = await buildMarketplaceSellerActor(ctx);
  if (!actor) {
    ctx.response.status = 401;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Authentication required",
      detail:
        "Active pharmacy or supplier workspace context is required (X-Mediloop-Tenant-Id + X-Mediloop-Membership-Id).",
    };
    return null;
  }
  return actor;
}

async function readJsonBody(ctx: Context): Promise<Record<string, unknown>> {
  try {
    const contentLength = ctx.request.headers.get("content-length") ?? "0";
    const contentType = ctx.request.headers.get("content-type") ?? "";
    if (contentLength === "0" || !contentType.includes("json")) return {};
    return await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function createMarketplaceSellerShipmentRoutes(
  service: MarketplaceShipmentService = marketplaceShipmentService(),
): Router {
  const router = new Router();

  router.get("/api/marketplace/seller/shipments", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      const sp = ctx.request.url.searchParams;
      const result = await service.listSellerShipments(actor, {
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
  });

  router.get(
    "/api/marketplace/seller/shipments/:shipmentId",
    async (ctx: RouterContext<"/api/marketplace/seller/shipments/:shipmentId">) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const shipment = await service.getSellerShipment(actor, ctx.params.shipmentId);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = { shipment };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/seller/shipments/:shipmentId/mark-dispatched",
    async (
      ctx: RouterContext<"/api/marketplace/seller/shipments/:shipmentId/mark-dispatched">,
    ) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const body = await readJsonBody(ctx);
        const shipment = await service.markDispatched(
          actor,
          ctx.params.shipmentId,
          body,
        );
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = { shipment };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/seller/shipments/:shipmentId/mark-delivered",
    async (
      ctx: RouterContext<"/api/marketplace/seller/shipments/:shipmentId/mark-delivered">,
    ) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const shipment = await service.markDelivered(actor, ctx.params.shipmentId);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = { shipment };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/seller/shipments/:shipmentId/mark-failed",
    async (
      ctx: RouterContext<"/api/marketplace/seller/shipments/:shipmentId/mark-failed">,
    ) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const shipment = await service.markFailed(actor, ctx.params.shipmentId);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = { shipment };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceSellerShipmentRoutes = createMarketplaceSellerShipmentRoutes();
