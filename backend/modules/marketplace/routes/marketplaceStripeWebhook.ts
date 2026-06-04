/**
 * PR-9 — Stripe webhook route for marketplace order payments.
 *
 * POST /api/webhooks/stripe/marketplace
 *
 * Separate from pharmacy-order webhook at /api/webhooks/stripe/orders.
 * Configure a dedicated Stripe webhook endpoint in the dashboard
 * pointing here, filtered to checkout.session.completed (and optionally
 * payment_intent.succeeded).
 */

import { type Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import type { MarketplacePaymentWebhookService } from "../services/marketplacePaymentWebhookService.ts";
import { defaultMarketplacePaymentWebhookService } from "../services/marketplacePaymentWebhookService.ts";
import type {
  PaymentWebhookInput,
  WebhookProcessingOutcome,
} from "../../prescriptions/types/index.ts";

export type StripeSignatureVerifier = (
  rawBody: string,
  signature: string,
) => Stripe.Event;

function resolveWebhookSecret(): string | undefined {
  return Deno.env.get("STRIPE_WEBHOOK_SECRET_MARKETPLACE")?.trim() ||
    Deno.env.get("STRIPE_WEBHOOK_SECRET_ORDERS")?.trim();
}

function defaultVerifier(): StripeSignatureVerifier {
  const secret = resolveWebhookSecret();
  if (!secret) {
    return () => {
      throw new Error(
        "Webhook verification failed: STRIPE_WEBHOOK_SECRET_MARKETPLACE is not set",
      );
    };
  }
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
    apiVersion: "2023-10-16",
    httpClient: Stripe.createFetchHttpClient(),
  });
  return (rawBody, signature) =>
    stripe.webhooks.constructEvent(rawBody, signature, secret);
}

export interface MarketplaceStripeWebhookRouteDeps {
  service?: MarketplacePaymentWebhookService;
  verifier?: StripeSignatureVerifier;
}

export function createMarketplaceStripeWebhookHandler(
  deps: MarketplaceStripeWebhookRouteDeps = {},
): (ctx: Context) => Promise<void> {
  return async (ctx: Context) => {
    const signature = ctx.request.headers.get("stripe-signature");
    if (!signature) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Missing stripe-signature header" };
      return;
    }

    let rawBody: string;
    try {
      rawBody = await ctx.request.body({ type: "text" }).value;
    } catch (err) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "Could not read request body",
        message: err instanceof Error ? err.message : String(err),
      };
      return;
    }

    const verify = deps.verifier ?? defaultVerifier();
    let event: Stripe.Event;
    try {
      event = verify(rawBody, signature);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error(
        "[MarketplaceStripeWebhook] signature verification failed:",
        message,
      );
      ctx.response.status = 400;
      ctx.response.body = {
        error: "Webhook verification failed",
        message,
      };
      return;
    }

    const input: PaymentWebhookInput = {
      eventId: event.id,
      eventType: event.type,
      rawEvent: event as unknown as Record<string, unknown>,
      object: event.data.object as Record<string, unknown>,
    };

    const service = deps.service ?? defaultMarketplacePaymentWebhookService();

    let outcome: WebhookProcessingOutcome;
    try {
      outcome = await service.handleEvent(input);
    } catch (err) {
      console.error("[MarketplaceStripeWebhook] unexpected handler error:", err);
      ctx.response.status = 500;
      ctx.response.body = {
        error: "Internal server error",
        eventId: event.id,
      };
      return;
    }

    if (outcome.outcome === "failed") {
      console.warn(
        "[MarketplaceStripeWebhook] domain handler reported failure:",
        JSON.stringify(outcome),
      );
    }

    ctx.response.status = 200;
    ctx.response.body = { received: true, outcome };
  };
}

export function createMarketplaceStripeWebhookRoutes(
  deps: MarketplaceStripeWebhookRouteDeps = {},
): Router {
  const router = new Router();
  router.post(
    "/api/webhooks/stripe/marketplace",
    createMarketplaceStripeWebhookHandler(deps),
  );
  return router;
}

export const marketplaceStripeWebhookRoutes = createMarketplaceStripeWebhookRoutes();
