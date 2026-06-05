/**
 * PR-19 — Marketplace product subscription routes.
 */

import { Context, Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  MarketplaceProductSubscriptionError,
  marketplaceProductSubscriptionService,
  MarketplaceProductSubscriptionService,
} from "../services/marketplaceProductSubscriptionService.ts";
import { MarketplaceProfileNotActiveError } from "../services/marketplaceCustomerProfileService.ts";

function requireUserId(ctx: Context): string | null {
  return ctx.state.user?.id ?? null;
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof MarketplaceProductSubscriptionError) {
    const status = err.code === "SUBSCRIPTION_NOT_FOUND"
      ? 404
      : err.code === "SUBSCRIPTION_CANCELLED" || err.code === "SUBSCRIPTION_PAUSED"
      ? 409
      : err.code === "ITEM_NOT_SUBSCRIPTION_ELIGIBLE" ||
          err.code === "LISTING_NOT_AVAILABLE"
      ? 409
      : err.code === "BILLING_CONSENT_REQUIRED" ||
          err.code === "UNKNOWN_CONSENT_VERSION" ||
          err.code === "PAYMENT_METHOD_NOT_FOUND" ||
          err.code === "SUBSCRIPTION_NOT_ELIGIBLE"
      ? 400
      : err.code === "invalid_id" ||
          err.code === "INVALID_FREQUENCY" ||
          err.code === "INVALID_INTERVAL_COUNT" ||
          err.code === "INVALID_QUANTITY" ||
          err.code === "ITEMS_REQUIRED" ||
          err.code === "TOO_MANY_ITEMS"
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

  console.error("[marketplaceProductSubscriptions] unexpected error:", err);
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

export function createMarketplaceProductSubscriptionRoutes(
  service: MarketplaceProductSubscriptionService = marketplaceProductSubscriptionService(),
): Router {
  const router = new Router();
  const billingRouter = createMarketplaceProductSubscriptionBillingRoutes(service);

  router.get("/api/marketplace/subscriptions", async (ctx: Context) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await service.listSubscriptions(userId);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.post("/api/marketplace/subscriptions", async (ctx: Context) => {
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
      ctx.response.body = await service.createSubscription(userId, body);
    } catch (err) {
      writeError(ctx, err);
    }
  });

  router.get(
    "/api/marketplace/subscriptions/:subscriptionId",
    async (ctx: RouterContext<"/api/marketplace/subscriptions/:subscriptionId">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.getSubscription(userId, ctx.params.subscriptionId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.patch(
    "/api/marketplace/subscriptions/:subscriptionId",
    async (ctx: RouterContext<"/api/marketplace/subscriptions/:subscriptionId">) => {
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
        ctx.response.body = await service.updateSubscription(
          userId,
          ctx.params.subscriptionId,
          body,
        );
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/subscriptions/:subscriptionId/pause",
    async (ctx: RouterContext<"/api/marketplace/subscriptions/:subscriptionId/pause">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.pauseSubscription(userId, ctx.params.subscriptionId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/subscriptions/:subscriptionId/resume",
    async (ctx: RouterContext<"/api/marketplace/subscriptions/:subscriptionId/resume">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.resumeSubscription(userId, ctx.params.subscriptionId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/subscriptions/:subscriptionId/cancel",
    async (ctx: RouterContext<"/api/marketplace/subscriptions/:subscriptionId/cancel">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.cancelSubscription(userId, ctx.params.subscriptionId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.post(
    "/api/marketplace/subscriptions/:subscriptionId/run-now",
    async (ctx: RouterContext<"/api/marketplace/subscriptions/:subscriptionId/run-now">) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = await service.runSubscriptionNow(userId, ctx.params.subscriptionId);
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  router.use(billingRouter.routes());
  router.use(billingRouter.allowedMethods());

  router.get(
    "/api/marketplace/subscriptions/:subscriptionId/billing-consent-preview",
    async (
      ctx: RouterContext<"/api/marketplace/subscriptions/:subscriptionId/billing-consent-preview">,
    ) => {
      const userId = requireUserId(ctx);
      if (!userId) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      try {
        await service.getSubscription(userId, ctx.params.subscriptionId);
        ctx.response.status = 200;
        ctx.response.type = "json";
        ctx.response.body = service.getBillingConsentPreview();
      } catch (err) {
        writeError(ctx, err);
      }
    },
  );

  return router;
}

export function enableAutoBillingHandler(
  service?: MarketplaceProductSubscriptionService,
) {
  return async (
    ctx: RouterContext<"/api/marketplace/subscriptions/:subscriptionId/enable-auto-billing">,
  ) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const body = await readJsonBody(ctx);
      const svc = service ?? marketplaceProductSubscriptionService();
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await svc.enableAutoBilling(
        userId,
        ctx.params.subscriptionId,
        body,
      );
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function disableAutoBillingHandler(
  service?: MarketplaceProductSubscriptionService,
) {
  return async (
    ctx: RouterContext<"/api/marketplace/subscriptions/:subscriptionId/disable-auto-billing">,
  ) => {
    const userId = requireUserId(ctx);
    if (!userId) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Unauthorized" };
      return;
    }
    try {
      const svc = service ?? marketplaceProductSubscriptionService();
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = await svc.disableAutoBilling(
        userId,
        ctx.params.subscriptionId,
      );
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function createMarketplaceProductSubscriptionBillingRoutes(
  service: MarketplaceProductSubscriptionService = marketplaceProductSubscriptionService(),
): Router {
  const router = new Router();
  router.post(
    "/api/marketplace/subscriptions/:subscriptionId/enable-auto-billing",
    enableAutoBillingHandler(service),
  );
  router.post(
    "/api/marketplace/subscriptions/:subscriptionId/disable-auto-billing",
    disableAutoBillingHandler(service),
  );
  return router;
}

export const marketplaceProductSubscriptionRoutes =
  createMarketplaceProductSubscriptionRoutes();
