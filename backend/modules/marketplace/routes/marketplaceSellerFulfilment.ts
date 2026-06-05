/**
 * PR-10 — Seller fulfilment routes for marketplace orders.
 *
 * GET  /api/marketplace/seller/fulfilments
 * GET  /api/marketplace/seller/fulfilments/:fulfilmentId
 * POST /api/marketplace/seller/fulfilments/:fulfilmentId/accept
 * POST /api/marketplace/seller/fulfilments/:fulfilmentId/start-preparation
 * POST /api/marketplace/seller/fulfilments/:fulfilmentId/mark-ready
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { buildMarketplaceSellerActor } from "./buildMarketplaceSellerActor.ts";
import {
  MarketplaceSellerFulfilmentService,
  marketplaceSellerFulfilmentService,
} from "../services/marketplaceSellerFulfilmentService.ts";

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
  console.error("[marketplaceSellerFulfilmentRoutes] unexpected error:", err);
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

export function createMarketplaceSellerFulfilmentRoutes(
  service: MarketplaceSellerFulfilmentService = marketplaceSellerFulfilmentService(),
): Router {
  const router = new Router();

  router.get("/api/marketplace/seller/fulfilments", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      const sp = ctx.request.url.searchParams;
      const result = await service.listFulfilments(actor, {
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
    "/api/marketplace/seller/fulfilments/:fulfilmentId",
    async (ctx: RouterContext<"/api/marketplace/seller/fulfilments/:fulfilmentId">) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const fulfilment = await service.getFulfilment(
          actor,
          ctx.params.fulfilmentId,
        );
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = { fulfilment };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/seller/fulfilments/:fulfilmentId/accept",
    async (ctx: RouterContext<"/api/marketplace/seller/fulfilments/:fulfilmentId/accept">) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const fulfilment = await service.accept(actor, ctx.params.fulfilmentId);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = { fulfilment };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/seller/fulfilments/:fulfilmentId/start-preparation",
    async (
      ctx: RouterContext<"/api/marketplace/seller/fulfilments/:fulfilmentId/start-preparation">,
    ) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const fulfilment = await service.startPreparation(
          actor,
          ctx.params.fulfilmentId,
        );
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = { fulfilment };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/seller/fulfilments/:fulfilmentId/mark-ready",
    async (ctx: RouterContext<"/api/marketplace/seller/fulfilments/:fulfilmentId/mark-ready">) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const fulfilment = await service.markReady(actor, ctx.params.fulfilmentId);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = { fulfilment };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceSellerFulfilmentRoutes =
  createMarketplaceSellerFulfilmentRoutes();
