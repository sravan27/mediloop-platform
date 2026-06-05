/**
 * PR-15 — Marketplace saved product list routes.
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  MarketplaceSavedProductError,
  marketplaceSavedProductService,
  MarketplaceSavedProductService,
} from "../services/marketplaceSavedProductService.ts";
import { MarketplaceProfileNotActiveError } from "../services/marketplaceCustomerProfileService.ts";

function requireUserId(ctx: Context): string | null {
  return ctx.state.user?.id ?? null;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof MarketplaceSavedProductError) {
    const status = err.code === "LIST_NOT_FOUND" || err.code === "ITEM_NOT_FOUND"
      ? 404
      : err.code === "DUPLICATE_LIST_NAME" ||
          err.code === "CANNOT_DELETE_DEFAULT_LIST" ||
          err.code === "LISTING_NOT_SAVABLE"
      ? 409
      : err.code === "invalid_id" ||
          err.code === "LIST_NAME_REQUIRED" ||
          err.code === "LIST_NAME_TOO_LONG"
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

  console.error("[marketplaceSavedProducts] unexpected error:", err);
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

export function createMarketplaceSavedProductRoutes(
  service: MarketplaceSavedProductService = marketplaceSavedProductService(),
): Router {
  const router = new Router();

  router.get("/api/marketplace/saved-lists", async (ctx: Context) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listLists(userId);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.post("/api/marketplace/saved-lists", async (ctx: Context) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const body = await readJsonBody(ctx);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = await service.createList(userId, body);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.patch(
    "/api/marketplace/saved-lists/:listId",
    async (ctx: RouterContext<"/api/marketplace/saved-lists/:listId">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        const body = await readJsonBody(ctx);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.updateList(
          userId,
          ctx.params.listId,
          body,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.delete(
    "/api/marketplace/saved-lists/:listId",
    async (ctx: RouterContext<"/api/marketplace/saved-lists/:listId">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.deleteList(userId, ctx.params.listId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.get(
    "/api/marketplace/saved-lists/:listId/items",
    async (ctx: RouterContext<"/api/marketplace/saved-lists/:listId/items">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.listItems(userId, ctx.params.listId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/saved-lists/:listId/items",
    async (ctx: RouterContext<"/api/marketplace/saved-lists/:listId/items">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        const body = await readJsonBody(ctx);
        ctx.response.status = 201;
        ctx.response.type = "json";
        ctx.response.body = await service.addItem(userId, ctx.params.listId, body);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.delete(
    "/api/marketplace/saved-lists/:listId/items/:itemId",
    async (ctx: RouterContext<
      "/api/marketplace/saved-lists/:listId/items/:itemId"
    >) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.removeItem(
          userId,
          ctx.params.listId,
          ctx.params.itemId,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/listings/:listingId/save",
    async (ctx: RouterContext<"/api/marketplace/listings/:listingId/save">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 201;
        ctx.response.type = "json";
        ctx.response.body = await service.saveListing(userId, ctx.params.listingId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.delete(
    "/api/marketplace/listings/:listingId/save",
    async (ctx: RouterContext<"/api/marketplace/listings/:listingId/save">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.unsaveListing(userId, ctx.params.listingId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.get(
    "/api/marketplace/listings/:listingId/save-state",
    async (ctx: RouterContext<"/api/marketplace/listings/:listingId/save-state">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.getListingSaveState(
          userId,
          ctx.params.listingId,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export const marketplaceSavedProductRoutes = createMarketplaceSavedProductRoutes();
