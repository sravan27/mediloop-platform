/**
 * PR-18 — Seller workspace webhook management.
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { buildMarketplaceSellerActor } from "./buildMarketplaceSellerActor.ts";
import {
  MarketplaceSupplierWebhookService,
  marketplaceSupplierWebhookService,
} from "../services/marketplaceSupplierWebhookService.ts";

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
  console.error("[marketplaceSellerWebhooks] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

async function requireSellerActor(ctx: Context) {
  const actor = await buildMarketplaceSellerActor(ctx);
  if (!actor) {
    ctx.response.status = 401;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Authentication required",
      detail:
        "Active supplier workspace context is required (X-Mediloop-Tenant-Id + X-Mediloop-Membership-Id).",
    };
    return null;
  }
  return actor;
}

export function createMarketplaceSellerWebhookRoutes(
  service: MarketplaceSupplierWebhookService = marketplaceSupplierWebhookService,
): Router {
  const router = new Router();

  router.get("/api/marketplace/seller/webhooks", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listEndpoints(actor);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.post("/api/marketplace/seller/webhooks", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      const body = await ctx.request.body({ type: "json" }).value;
      const result = await service.createEndpoint(actor, body);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.patch(
    "/api/marketplace/seller/webhooks/:endpointId",
    async (ctx: Context) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const body = await ctx.request.body({ type: "json" }).value;
        const endpoint = await service.updateEndpoint(
          actor,
          ctx.params.endpointId ?? "",
          body,
        );
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = { endpoint };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.delete(
    "/api/marketplace/seller/webhooks/:endpointId",
    async (ctx: Context) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        await service.deleteEndpoint(actor, ctx.params.endpointId ?? "");
        ctx.response.status = 204;
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/seller/webhooks/:endpointId/test",
    async (ctx: Context) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const result = await service.testEndpoint(
          actor,
          ctx.params.endpointId ?? "",
        );
        ctx.response.status = 202;
        ctx.response.type = "json";
        ctx.response.body = result;
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceSellerWebhookRoutes =
  createMarketplaceSellerWebhookRoutes();
