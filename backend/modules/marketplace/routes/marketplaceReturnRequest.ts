/**
 * PR-12 — Buyer return request routes.
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  MarketplaceReturnError,
  marketplaceReturnRequestService,
  MarketplaceReturnRequestService,
} from "../services/marketplaceReturnRequestService.ts";
import { MarketplaceProfileNotActiveError } from "../services/marketplaceCustomerProfileService.ts";

function requireUserId(ctx: Context): string | null {
  return ctx.state.user?.id ?? null;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof MarketplaceReturnError) {
    const status = err.code === "ORDER_NOT_FOUND" || err.code === "RETURN_NOT_FOUND"
      ? 404
      : err.code === "INVALID_RETURN_TRANSITION" ||
          err.code === "DUPLICATE_ACTIVE_RETURN" ||
          err.code === "RETURN_QUANTITY_EXCEEDS_PURCHASED" ||
          err.code === "ITEM_NOT_RETURNABLE" ||
          err.code === "ORDER_NOT_PAID" ||
          err.code === "RETURN_NOT_DELIVERED"
      ? 409
      : err.code === "invalid_id" ||
          err.code === "RETURN_REASON_REQUIRED" ||
          err.code === "RETURN_ITEMS_REQUIRED" ||
          err.code === "RETURN_ITEM_INVALID" ||
          err.code === "RETURN_QUANTITY_INVALID"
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

  console.error("[marketplaceReturnRequestRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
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

export function createMarketplaceReturnRequestRoutes(
  service: MarketplaceReturnRequestService = marketplaceReturnRequestService(),
): Router {
  const router = new Router();

  router.post(
    "/api/marketplace/orders/:orderId/returns",
    async (ctx: RouterContext<"/api/marketplace/orders/:orderId/returns">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.type = "json";
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        const body = await readJsonBody(ctx);
        ctx.response.status = 201;
        ctx.response.type = "json";
        ctx.response.body = await service.createReturnRequest(
          userId,
          ctx.params.orderId,
          body,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.get("/api/marketplace/returns", async (ctx: Context) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const sp = ctx.request.url.searchParams;
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listBuyerReturns(userId, {
        limit: sp.get("limit"),
        offset: sp.get("offset"),
      });
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.get(
    "/api/marketplace/returns/:returnId",
    async (ctx: RouterContext<"/api/marketplace/returns/:returnId">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.type = "json";
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = {
          returnRequest: await service.getBuyerReturn(userId, ctx.params.returnId),
        };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/returns/:returnId/cancel",
    async (ctx: RouterContext<"/api/marketplace/returns/:returnId/cancel">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.type = "json";
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = {
          returnRequest: await service.cancelBuyerReturn(userId, ctx.params.returnId),
        };
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceReturnRequestRoutes = createMarketplaceReturnRequestRoutes();
