/**
 * PR-21 — Public marketplace promotional placements (no auth).
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  MarketplacePublicAdError,
  marketplacePublicAdPlacementService,
  MarketplacePublicAdPlacementService,
} from "../services/marketplacePublicAdPlacementService.ts";

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof MarketplacePublicAdError) {
    ctx.response.status = 400;
    ctx.response.type = "json";
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  console.error("[marketplacePublicAdPlacements] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

async function readJsonBody(ctx: Context): Promise<Record<string, unknown>> {
  try {
    return await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function createMarketplacePublicAdPlacementRoutes(
  service: MarketplacePublicAdPlacementService = marketplacePublicAdPlacementService(),
): Router {
  const router = new Router();

  router.get("/api/public/marketplace/ad-placements", async (ctx: Context) => {
    try {
      const url = ctx.request.url;
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listPlacements({
        placement: url.searchParams.get("placement"),
        category: url.searchParams.get("category"),
        limit: url.searchParams.get("limit")
          ? Number(url.searchParams.get("limit"))
          : undefined,
      });
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.post("/api/public/marketplace/ad-impressions", async (ctx: Context) => {
    try {
      const body = await readJsonBody(ctx);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = await service.recordImpression(body);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.post("/api/public/marketplace/ad-clicks", async (ctx: Context) => {
    try {
      const body = await readJsonBody(ctx);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = await service.recordClick(body);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  return router;
}

export const marketplacePublicAdPlacementRoutes =
  createMarketplacePublicAdPlacementRoutes();
