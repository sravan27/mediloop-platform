/**
 * PR-18 — Seller workspace API key management.
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { buildMarketplaceSellerActor } from "./buildMarketplaceSellerActor.ts";
import {
  MarketplaceSupplierApiKeyService,
  marketplaceSupplierApiKeyService,
} from "../services/marketplaceSupplierApiKeyService.ts";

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
  console.error("[marketplaceSellerApiKeys] unexpected error:", err);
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

export function createMarketplaceSellerApiKeyRoutes(
  service: MarketplaceSupplierApiKeyService = marketplaceSupplierApiKeyService,
): Router {
  const router = new Router();

  router.get("/api/marketplace/seller/api-keys", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listKeys(actor);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.post("/api/marketplace/seller/api-keys", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      const body = await ctx.request.body({ type: "json" }).value;
      const result = await service.createKey(actor, body);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.delete(
    "/api/marketplace/seller/api-keys/:keyId",
    async (ctx: Context) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const key = await service.revokeKey(actor, ctx.params.keyId ?? "");
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = { key };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceSellerApiKeyRoutes = createMarketplaceSellerApiKeyRoutes();
