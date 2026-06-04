import { Router } from "oak";
import {
  MarketplaceCartError,
  marketplaceCartService,
} from "../services/marketplaceCartService.ts";
import { MarketplaceProfileNotActiveError } from "../services/marketplaceCustomerProfileService.ts";

const marketplaceCartRoutes = new Router();

function requireUserId(ctx: {
  state: { user?: { id?: string } };
}): string | null {
  return ctx.state.user?.id ?? null;
}

function cartErrorResponse(ctx: { response: { status: number; body: unknown } }, err: unknown) {
  if (err instanceof MarketplaceCartError) {
    if (err.code === "LISTING_NOT_AVAILABLE") {
      ctx.response.status = 404;
      ctx.response.body = {
        error: err.message,
        code: err.code,
        details: err.details,
      };
      return;
    }
    if (err.code === "CART_ITEM_NOT_FOUND") {
      ctx.response.status = 404;
      ctx.response.body = { error: err.message, code: err.code };
      return;
    }
    if (err.code === "INVALID_QUANTITY") {
      ctx.response.status = 400;
      ctx.response.body = { error: err.message, code: err.code };
      return;
    }
    if (err.code === "QUANTITY_EXCEEDS_AVAILABLE") {
      ctx.response.status = 409;
      ctx.response.body = {
        error: err.message,
        code: err.code,
        details: err.details,
      };
      return;
    }
  }

  const msg = err instanceof Error ? err.message : String(err);
  if (msg === "LISTING_NOT_AVAILABLE") {
    ctx.response.status = 404;
    ctx.response.body = { error: "Listing is not available for public marketplace cart" };
    return;
  }
  if (msg === "CART_ITEM_NOT_FOUND") {
    ctx.response.status = 404;
    ctx.response.body = { error: "Cart item not found" };
    return;
  }
  if (msg === "INVALID_QUANTITY") {
    ctx.response.status = 400;
    ctx.response.body = { error: "Quantity must be greater than zero" };
    return;
  }
  if (err instanceof MarketplaceProfileNotActiveError) {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Marketplace account is not active",
      status: err.status,
    };
    return;
  }
  console.error("[marketplace/cart] error:", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Cart operation failed" };
}

marketplaceCartRoutes.get("/api/marketplace/cart", async (ctx) => {
  const userId = requireUserId(ctx);
  if (!userId) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  try {
    ctx.response.body = await marketplaceCartService.getOrCreateCart(userId);
  } catch (err) {
    cartErrorResponse(ctx, err);
  }
});

marketplaceCartRoutes.post("/api/marketplace/cart/items", async (ctx) => {
  const userId = requireUserId(ctx);
  if (!userId) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  try {
    const body = await ctx.request.body({ type: "json" }).value as Record<
      string,
      unknown
    >;
    const listingId = typeof body.listingId === "string"
      ? body.listingId.trim()
      : typeof body.listing_id === "string"
      ? body.listing_id.trim()
      : "";
    const quantity = Number(body.quantity ?? 1);

    if (!listingId) {
      ctx.response.status = 400;
      ctx.response.body = { error: "listingId is required" };
      return;
    }

    ctx.response.body = await marketplaceCartService.addItem(
      userId,
      listingId,
      quantity,
    );
  } catch (err) {
    cartErrorResponse(ctx, err);
  }
});

marketplaceCartRoutes.patch(
  "/api/marketplace/cart/items/:itemId",
  async (ctx) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const itemId = ctx.params.itemId?.trim() ?? "";
      const body = await ctx.request.body({ type: "json" }).value as Record<
        string,
        unknown
      >;
      const quantity = Number(body.quantity);
      if (!itemId || !Number.isFinite(quantity)) {
        ctx.response.status = 400;
        ctx.response.body = { error: "itemId and quantity are required" };
        return;
      }
      ctx.response.body = await marketplaceCartService.updateItemQuantity(
        userId,
        itemId,
        quantity,
      );
    } catch (err) {
      cartErrorResponse(ctx, err);
    }
  },
);

marketplaceCartRoutes.delete(
  "/api/marketplace/cart/items/:itemId",
  async (ctx) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const itemId = ctx.params.itemId?.trim() ?? "";
      if (!itemId) {
        ctx.response.status = 400;
        ctx.response.body = { error: "itemId is required" };
        return;
      }
      ctx.response.body = await marketplaceCartService.deleteItem(userId, itemId);
    } catch (err) {
      cartErrorResponse(ctx, err);
    }
  },
);

marketplaceCartRoutes.post("/api/marketplace/cart/merge", async (ctx) => {
  const userId = requireUserId(ctx);
  if (!userId) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  try {
    const body = await ctx.request.body({ type: "json" }).value as Record<
      string,
      unknown
    >;
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems
      .map((entry) => {
        if (!entry || typeof entry !== "object") return null;
        const row = entry as Record<string, unknown>;
        const listingId = typeof row.listingId === "string"
          ? row.listingId
          : typeof row.listing_id === "string"
          ? row.listing_id
          : "";
        const quantity = Number(row.quantity ?? 1);
        return { listingId: listingId.trim(), quantity };
      })
      .filter((x): x is { listingId: string; quantity: number } =>
        Boolean(x?.listingId)
      );

    ctx.response.body = await marketplaceCartService.mergeGuestItems(
      userId,
      items,
    );
  } catch (err) {
    cartErrorResponse(ctx, err);
  }
});

marketplaceCartRoutes.delete("/api/marketplace/cart", async (ctx) => {
  const userId = requireUserId(ctx);
  if (!userId) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  try {
    ctx.response.body = await marketplaceCartService.clearCart(userId);
  } catch (err) {
    cartErrorResponse(ctx, err);
  }
});

export { marketplaceCartRoutes };
