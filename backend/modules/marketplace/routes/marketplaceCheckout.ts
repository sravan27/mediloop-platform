import { Router } from "oak";
import {
  MarketplaceCheckoutError,
  marketplaceCheckoutService,
} from "../services/marketplaceCheckoutService.ts";
import {
  marketplaceOrderShippingAddressService,
  parseShippingAddressInput,
} from "../services/marketplaceOrderShippingAddressService.ts";
import {
  getMarketplaceOrderPaymentService,
  MarketplaceOrderPaymentError,
} from "../services/marketplaceOrderPaymentService.ts";
import { MarketplaceProfileNotActiveError } from "../services/marketplaceCustomerProfileService.ts";

const marketplaceCheckoutRoutes = new Router();

function requireUserId(ctx: {
  state: { user?: { id?: string } };
}): string | null {
  return ctx.state.user?.id ?? null;
}

function checkoutErrorResponse(
  ctx: { response: { status: number; body: unknown } },
  err: unknown,
) {
  if (err instanceof MarketplaceCheckoutError) {
    if (err.code === "EMPTY_CART") {
      ctx.response.status = 400;
      ctx.response.body = { error: err.message, code: err.code };
      return;
    }
    if (err.code === "LISTING_NOT_AVAILABLE") {
      ctx.response.status = 409;
      ctx.response.body = {
        error: err.message,
        code: err.code,
        details: err.details,
      };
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
    if (err.code === "PRICE_UNAVAILABLE") {
      ctx.response.status = 409;
      ctx.response.body = {
        error: err.message,
        code: err.code,
        details: err.details,
      };
      return;
    }
    if (err.code === "ORDER_NOT_FOUND") {
      ctx.response.status = 404;
      ctx.response.body = { error: err.message, code: err.code };
      return;
    }
    if (err.code === "CART_NOT_ACTIVE") {
      ctx.response.status = 409;
      ctx.response.body = { error: err.message, code: err.code };
      return;
    }
    if (err.code === "SHIPPING_ADDRESS_INVALID") {
      ctx.response.status = 400;
      ctx.response.body = {
        error: err.message,
        code: err.code,
        details: err.details,
      };
      return;
    }
    if (err.code === "ORDER_NOT_ADDRESSABLE") {
      ctx.response.status = 409;
      ctx.response.body = { error: err.message, code: err.code };
      return;
    }
  }

  if (err instanceof MarketplaceProfileNotActiveError) {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Marketplace account is not active",
      status: err.status,
    };
    return;
  }

  console.error("[marketplace/checkout] error:", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Checkout operation failed" };
}

function paymentErrorResponse(
  ctx: { response: { status: number; body: unknown } },
  err: unknown,
) {
  if (err instanceof MarketplaceOrderPaymentError) {
    if (err.code === "ORDER_NOT_FOUND") {
      ctx.response.status = 404;
      ctx.response.body = { error: err.message, code: err.code };
      return;
    }
    if (err.code === "ORDER_NOT_PAYABLE" || err.code === "ORDER_AMOUNT_MISMATCH" ||
      err.code === "DELIVERY_QUOTE_REQUIRED") {
      ctx.response.status = 409;
      ctx.response.body = {
        error: err.message,
        code: err.code,
        details: err.details,
      };
      return;
    }
    if (err.code === "STRIPE_NOT_CONFIGURED") {
      ctx.response.status = 503;
      ctx.response.body = { error: err.message, code: err.code };
      return;
    }
    if (err.code === "PAYMENT_PROVIDER_ERROR") {
      ctx.response.status = 502;
      ctx.response.body = { error: err.message, code: err.code };
      return;
    }
  }

  if (err instanceof MarketplaceProfileNotActiveError) {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Marketplace account is not active",
      status: err.status,
    };
    return;
  }

  console.error("[marketplace/payment] error:", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Payment request failed" };
}

marketplaceCheckoutRoutes.post("/api/marketplace/checkout", async (ctx) => {
  const userId = requireUserId(ctx);
  if (!userId) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  try {
    ctx.response.body = await marketplaceCheckoutService.checkout(userId);
  } catch (err) {
    checkoutErrorResponse(ctx, err);
  }
});

marketplaceCheckoutRoutes.get("/api/marketplace/orders", async (ctx) => {
  const userId = requireUserId(ctx);
  if (!userId) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }
  try {
    ctx.response.body = await marketplaceCheckoutService.listOrders(userId);
  } catch (err) {
    checkoutErrorResponse(ctx, err);
  }
});

marketplaceCheckoutRoutes.get(
  "/api/marketplace/orders/:orderId",
  async (ctx) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const orderId = ctx.params.orderId?.trim() ?? "";
      if (!orderId) {
        ctx.response.status = 400;
        ctx.response.body = { error: "orderId is required" };
        return;
      }
      ctx.response.body = await marketplaceCheckoutService.getOrder(
        userId,
        orderId,
      );
    } catch (err) {
      checkoutErrorResponse(ctx, err);
    }
  },
);

marketplaceCheckoutRoutes.post(
  "/api/marketplace/orders/:orderId/request-payment",
  async (ctx) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const orderId = ctx.params.orderId?.trim() ?? "";
      if (!orderId) {
        ctx.response.status = 400;
        ctx.response.body = { error: "orderId is required" };
        return;
      }
      let body: Record<string, unknown> = {};
      try {
        body = await ctx.request.body({ type: "json" }).value as Record<
          string,
          unknown
        >;
      } catch {
        body = {};
      }
      ctx.response.body = await getMarketplaceOrderPaymentService().requestPayment(
        userId,
        orderId,
        body,
      );
    } catch (err) {
      paymentErrorResponse(ctx, err);
    }
  },
);

marketplaceCheckoutRoutes.put(
  "/api/marketplace/orders/:orderId/shipping-address",
  async (ctx) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const orderId = ctx.params.orderId?.trim() ?? "";
      if (!orderId) {
        ctx.response.status = 400;
        ctx.response.body = { error: "orderId is required" };
        return;
      }
      let body: Record<string, unknown> = {};
      try {
        body = await ctx.request.body({ type: "json" }).value as Record<
          string,
          unknown
        >;
      } catch {
        ctx.response.status = 400;
        ctx.response.body = { error: "Invalid JSON body" };
        return;
      }
      const input = parseShippingAddressInput(body);
      ctx.response.body = await marketplaceOrderShippingAddressService
        .saveShippingAddress(userId, orderId, input);
    } catch (err) {
      checkoutErrorResponse(ctx, err);
    }
  },
);

export { marketplaceCheckoutRoutes };
