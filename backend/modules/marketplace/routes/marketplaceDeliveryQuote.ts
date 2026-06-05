/**
 * PR-13 — Buyer delivery quote route.
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  MarketplaceDeliveryPricingError,
  marketplaceDeliveryPricingService,
  MarketplaceDeliveryPricingService,
} from "../services/marketplaceDeliveryPricingService.ts";
import { MarketplaceProfileNotActiveError } from "../services/marketplaceCustomerProfileService.ts";

function requireUserId(ctx: Context): string | null {
  return ctx.state.user?.id ?? null;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof MarketplaceDeliveryPricingError) {
    const status = err.code === "ORDER_NOT_FOUND" ? 404
      : err.code === "DELIVERY_METHOD_UNAVAILABLE" ||
          err.code === "PRICING_RULE_NOT_FOUND" ||
          err.code === "ORDER_NOT_QUOTABLE"
      ? 409
      : err.code === "invalid_id" ||
          err.code === "SHIPPING_ADDRESS_REQUIRED" ||
          err.code === "SHIPPING_ADDRESS_INVALID" ||
          err.code === "INVALID_DELIVERY_METHOD"
      ? 400
      : 400;

    ctx.response.status = status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
    return;
  }

  if (err instanceof MarketplaceProfileNotActiveError) {
    ctx.response.status = 403;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Marketplace account is not active",
      status: err.status,
    };
    return;
  }

  console.error("[marketplaceDeliveryQuoteRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readJsonBody(ctx: Context): Promise<Record<string, unknown>> {
  try {
    return await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function createMarketplaceDeliveryQuoteRoutes(
  service: MarketplaceDeliveryPricingService = marketplaceDeliveryPricingService(),
): Router {
  const router = new Router();

  router.post("/api/marketplace/delivery/quote", async (ctx: Context) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const body = await readJsonBody(ctx);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.quoteDelivery(userId, body);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  return router;
}

export const marketplaceDeliveryQuoteRoutes = createMarketplaceDeliveryQuoteRoutes();
