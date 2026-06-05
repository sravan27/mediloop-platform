/**
 * PR-21 — Supplier marketplace ad campaign routes.
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { buildMarketplaceSellerActor } from "./buildMarketplaceSellerActor.ts";
import {
  MarketplaceAdCampaignError,
  marketplaceAdCampaignService,
  MarketplaceAdCampaignService,
} from "../services/marketplaceAdCampaignService.ts";

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof MarketplaceAdCampaignError) {
    const status = err.code === "CAMPAIGN_NOT_FOUND" ? 404
      : err.code === "FORBIDDEN" || err.code === "SUPPLIER_WORKSPACE_REQUIRED" ? 403
      : err.code === "CAMPAIGN_ACTIVE" || err.code === "CAMPAIGN_NOT_EDITABLE" ||
          err.code === "LISTING_NOT_OWNED" || err.code === "LISTING_NOT_AD_ELIGIBLE"
      ? 409
      : 400;
    ctx.response.status = status;
    ctx.response.type = "json";
    ctx.response.body = { error: err.message, code: err.code, details: err.details };
    return;
  }
  console.error("[marketplaceSellerAdCampaigns] unexpected error:", err);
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

async function readJsonBody(ctx: Context): Promise<Record<string, unknown>> {
  try {
    return await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function createMarketplaceSellerAdCampaignRoutes(
  service: MarketplaceAdCampaignService = marketplaceAdCampaignService(),
): Router {
  const router = new Router();

  router.get("/api/marketplace/seller/ad-campaigns", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listCampaigns(actor);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.get("/api/marketplace/seller/ad-campaigns/analytics/summary", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.getAnalyticsSummary(actor);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.post("/api/marketplace/seller/ad-campaigns", async (ctx: Context) => {
    const actor = await requireSellerActor(ctx);
    if (!actor) return;
    try {
      const body = await readJsonBody(ctx);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = await service.createCampaign(actor, body);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.get(
    "/api/marketplace/seller/ad-campaigns/:campaignId",
    async (ctx: RouterContext<"/api/marketplace/seller/ad-campaigns/:campaignId">) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.getCampaign(actor, ctx.params.campaignId, {
          includeMetrics: true,
        });
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.patch(
    "/api/marketplace/seller/ad-campaigns/:campaignId",
    async (ctx: RouterContext<"/api/marketplace/seller/ad-campaigns/:campaignId">) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const body = await readJsonBody(ctx);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.updateCampaign(actor, ctx.params.campaignId, body);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.delete(
    "/api/marketplace/seller/ad-campaigns/:campaignId",
    async (ctx: RouterContext<"/api/marketplace/seller/ad-campaigns/:campaignId">) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.deleteCampaign(actor, ctx.params.campaignId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceSellerAdCampaignRoutes = createMarketplaceSellerAdCampaignRoutes();
