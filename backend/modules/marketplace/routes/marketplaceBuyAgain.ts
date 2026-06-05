/**
 * PR-16 — Buy again / reorder route (marketplace.orders only).
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  MarketplaceBuyAgainError,
  marketplaceBuyAgainService,
  MarketplaceBuyAgainService,
} from "../services/marketplaceBuyAgainService.ts";
import { MarketplaceProfileNotActiveError } from "../services/marketplaceCustomerProfileService.ts";

function requireUserId(ctx: Context): string | null {
  return ctx.state.user?.id ?? null;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof MarketplaceBuyAgainError) {
    const status = err.code === "ORDER_NOT_FOUND" ? 404 : err.code === "ORDER_NOT_REORDERABLE"
      ? 409
      : err.code === "invalid_id"
      ? 400
      : 400;
    ctx.response.status = status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
    };
    return;
  }

  if (err instanceof MarketplaceProfileNotActiveError) {
    ctx.response.status = 403;
    ctx.response.type = "json";
    ctx.response.body = { error: "Marketplace account is not active", status: err.status };
    return;
  }

  console.error("[marketplaceBuyAgain] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

export function createMarketplaceBuyAgainRoutes(
  service: MarketplaceBuyAgainService = marketplaceBuyAgainService(),
): Router {
  const router = new Router();

  router.post(
    "/api/marketplace/orders/:orderId/buy-again",
    async (ctx: RouterContext<"/api/marketplace/orders/:orderId/buy-again">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.buyAgain(userId, ctx.params.orderId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceBuyAgainRoutes = createMarketplaceBuyAgainRoutes();
