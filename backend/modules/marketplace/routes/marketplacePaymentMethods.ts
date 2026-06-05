/**
 * PR-22 — Marketplace customer saved payment methods.
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  MarketplacePaymentMethodError,
  marketplacePaymentMethodService,
  MarketplacePaymentMethodService,
} from "../services/marketplacePaymentMethodService.ts";
import { MarketplaceProfileNotActiveError } from "../services/marketplaceCustomerProfileService.ts";
import { assertNoSensitivePaymentFields } from "../../payments/services/paymentDataBoundary.ts";
import { assertNoSensitiveMarketplacePaymentFields } from "../services/marketplacePaymentMethodBoundary.ts";

function requireUserId(ctx: Context): string | null {
  return ctx.state.user?.id ?? null;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof MarketplacePaymentMethodError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  if (err instanceof MarketplaceProfileNotActiveError) {
    ctx.response.status = 403;
    ctx.response.type = "json";
    ctx.response.body = { error: "Marketplace account is not active", status: err.status };
    return;
  }
  console.error("[marketplacePaymentMethods] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

function jsonBody(ctx: Context, status: number, body: Record<string, unknown>): void {
  assertNoSensitiveMarketplacePaymentFields(body);
  ctx.response.status = status;
  ctx.response.type = "json";
  ctx.response.body = body;
}

async function readJsonBody(ctx: Context): Promise<Record<string, unknown>> {
  try {
    return await ctx.request.body({ type: "json" }).value as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function listPaymentMethodsHandler(
  service?: MarketplacePaymentMethodService,
) {
  return async (ctx: Context) => {
    const svc = service ?? marketplacePaymentMethodService();
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const paymentMethods = await svc.list(userId);
      jsonBody(ctx, 200, { paymentMethods });
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function createSetupIntentHandler(
  service?: MarketplacePaymentMethodService,
) {
  return async (ctx: Context) => {
    const svc = service ?? marketplacePaymentMethodService();
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const result = await svc.createSetupIntent(userId);
      assertNoSensitivePaymentFields(result);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function confirmPaymentMethodHandler(
  service?: MarketplacePaymentMethodService,
) {
  return async (ctx: Context) => {
    const svc = service ?? marketplacePaymentMethodService();
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const body = await readJsonBody(ctx);
      const setupIntentId = String(body.setupIntentId ?? "").trim();
      if (!setupIntentId) {
        ctx.response.status = 400;
        ctx.response.body = { error: "setupIntentId is required" };
        return;
      }
      const paymentMethods = await svc.confirmSetupIntent(userId, setupIntentId);
      jsonBody(ctx, 200, { paymentMethods });
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function setDefaultPaymentMethodHandler(
  service?: MarketplacePaymentMethodService,
) {
  return async (
    ctx: RouterContext<"/api/marketplace/payment-methods/:paymentMethodId/default">,
  ) => {
    const svc = service ?? marketplacePaymentMethodService();
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        const paymentMethod = await svc.setDefault(userId, ctx.params.paymentMethodId);
        jsonBody(ctx, 200, { paymentMethod });
      } catch (err) {
        writeError(ctx, err);
      }
  };
}

export function removePaymentMethodHandler(
  service?: MarketplacePaymentMethodService,
) {
  return async (
    ctx: RouterContext<"/api/marketplace/payment-methods/:paymentMethodId">,
  ) => {
    const svc = service ?? marketplacePaymentMethodService();
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        await svc.remove(userId, ctx.params.paymentMethodId);
        jsonBody(ctx, 200, { ok: true });
      } catch (err) {
        writeError(ctx, err);
      }
  };
}

export function createMarketplacePaymentMethodRoutes(
  service?: MarketplacePaymentMethodService,
): Router {
  const router = new Router();

  router.get("/api/marketplace/payment-methods", listPaymentMethodsHandler(service));
  router.post(
    "/api/marketplace/payment-methods/setup-intent",
    createSetupIntentHandler(service),
  );
  router.post(
    "/api/marketplace/payment-methods/confirm",
    confirmPaymentMethodHandler(service),
  );
  router.post(
    "/api/marketplace/payment-methods/:paymentMethodId/default",
    setDefaultPaymentMethodHandler(service),
  );
  router.delete(
    "/api/marketplace/payment-methods/:paymentMethodId",
    removePaymentMethodHandler(service),
  );

  return router;
}

export const marketplacePaymentMethodRoutes = createMarketplacePaymentMethodRoutes();
// Note: routes are created without eagerly constructing the Stripe SDK-backed service.
