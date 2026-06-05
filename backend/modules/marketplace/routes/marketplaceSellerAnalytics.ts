/**
 * PR-17 — Supplier marketplace analytics (supplier workspace only).
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { buildMarketplaceSellerActor } from "./buildMarketplaceSellerActor.ts";
import {
  MarketplaceSupplierAnalyticsError,
  marketplaceSupplierAnalyticsService,
  MarketplaceSupplierAnalyticsService,
} from "../services/marketplaceSupplierAnalyticsService.ts";

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof MarketplaceSupplierAnalyticsError) {
    const status = err.code === "FORBIDDEN" ||
        err.code === "SUPPLIER_WORKSPACE_REQUIRED"
      ? 403
      : 400;
    ctx.response.status = status;
    ctx.response.type = "json";
    ctx.response.body = { error: err.message, code: err.code, details: err.details };
    return;
  }
  console.error("[marketplaceSellerAnalytics] unexpected error:", err);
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

function rangeParams(ctx: Context) {
  const url = ctx.request.url;
  return {
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
    period: url.searchParams.get("period"),
  };
}

export function createMarketplaceSellerAnalyticsRoutes(
  service: MarketplaceSupplierAnalyticsService = marketplaceSupplierAnalyticsService(),
): Router {
  const router = new Router();

  router.get(
    "/api/marketplace/seller/analytics/summary",
    async (ctx: Context) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const params = rangeParams(ctx);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.getSummary(actor, params);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.get(
    "/api/marketplace/seller/analytics/products",
    async (ctx: Context) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const params = rangeParams(ctx);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.getProducts(actor, params);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.get(
    "/api/marketplace/seller/analytics/timeseries",
    async (ctx: Context) => {
      const actor = await requireSellerActor(ctx);
      if (!actor) return;
      try {
        const params = rangeParams(ctx);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.getTimeseries(actor, params);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceSellerAnalyticsRoutes =
  createMarketplaceSellerAnalyticsRoutes();
