/**
 * Stripe webhook route for PHARMACY-ORDER payments — Phase 2 PR 6b.
 *
 * Distinct from the subscription webhook at
 * `POST /api/webhooks/stripe` (which lives in
 * `backend/modules/payments/routes/webhooks.ts` and queues events
 * into BullMQ for the SaaS lifecycle). Stripe supports multiple
 * webhook endpoints with per-endpoint event-type filtering, so
 * the operator configures TWO endpoints in the Stripe dashboard:
 *
 *   - /api/webhooks/stripe          -> subscription events
 *                                      (customer.*, invoice.*, etc.)
 *   - /api/webhooks/stripe/orders   -> pharmacy-order events
 *                                      (checkout.session.*,
 *                                       payment_intent.*)
 *
 * This route:
 *
 *   1. Reads the raw request body (signature verification needs
 *      the bytes exactly as Stripe sent them — JSON parsing
 *      first would change whitespace and break the HMAC).
 *
 *   2. Verifies the `stripe-signature` header against
 *      STRIPE_WEBHOOK_SECRET_ORDERS (a SEPARATE secret from the
 *      subscription endpoint's secret — they're rotated
 *      independently in Stripe). Failure -> 400 with body
 *      `{ error: "Webhook verification failed" }`.
 *
 *   3. Hands the verified event to `PaymentWebhookService.handleEvent`.
 *
 *   4. ALWAYS responds 200 for any non-signature outcome (processed,
 *      duplicate, ignored, failed) so Stripe stops retrying. A
 *      `failed` outcome is logged at warn level for operator
 *      follow-up — the ledger row carries the full error.
 *
 * The signature verifier is injected (defaults to the real Stripe
 * SDK) so the route is testable without env vars or network access.
 */

import { type Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import type { PaymentWebhookService } from "../services/paymentWebhookService.ts";
import { defaultPaymentWebhookService } from "../services/paymentWebhookServiceFactory.ts";
import type {
  PaymentWebhookInput,
  WebhookProcessingOutcome,
} from "../types/index.ts";

/**
 * Pluggable verifier — production uses `Stripe.webhooks.constructEvent`,
 * tests inject a fake. Returns a parsed Stripe.Event-like object,
 * throws on verification failure.
 */
export type StripeSignatureVerifier = (
  rawBody: string,
  signature: string,
) => Stripe.Event;

function defaultVerifier(): StripeSignatureVerifier {
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET_ORDERS");
  if (!secret) {
    // Fail closed: in production this would be a config error.
    // We surface as a verification failure (rather than a 500) so
    // Stripe doesn't retry indefinitely while ops fixes config.
    return () => {
      throw new Error(
        "Webhook verification failed: STRIPE_WEBHOOK_SECRET_ORDERS is not set",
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

export interface StripeOrderWebhookRouteDeps {
  service?: PaymentWebhookService;
  verifier?: StripeSignatureVerifier;
}

/**
 * Standalone handler — exported separately from the Router wrapper
 * so unit tests can call it with a fabricated Oak context without
 * spinning up a full server.
 */
export function createStripeOrderWebhookHandler(
  deps: StripeOrderWebhookRouteDeps = {},
): (ctx: Context) => Promise<void> {
  return async (ctx: Context) => {
    const signature = ctx.request.headers.get("stripe-signature");
    if (!signature) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Missing stripe-signature header" };
      return;
    }

    // Read the raw body. Oak's `body({ type: "text" })` gives us
    // the bytes as received, which is what HMAC verification needs.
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
      console.error("[StripeOrderWebhook] signature verification failed:", message);
      ctx.response.status = 400;
      ctx.response.body = {
        error: "Webhook verification failed",
        message,
      };
      return;
    }

    // Convert Stripe.Event -> service input. We pass the whole
    // event as rawEvent so the ledger captures the verified
    // payload, and surface event.data.object as `object` for the
    // convenience extractors in the service.
    const input: PaymentWebhookInput = {
      eventId: event.id,
      eventType: event.type,
      rawEvent: event as unknown as Record<string, unknown>,
      object: event.data.object as Record<string, unknown>,
    };

    const service = deps.service ?? defaultPaymentWebhookService();

    let outcome: WebhookProcessingOutcome;
    try {
      outcome = await service.handleEvent(input);
    } catch (err) {
      // Unexpected programmer error (assertion, missing field,
      // etc.). Return 500 so Stripe retries — this is a genuine
      // server bug, not an event we know we can't action.
      console.error("[StripeOrderWebhook] unexpected handler error:", err);
      ctx.response.status = 500;
      ctx.response.body = {
        error: "Internal server error",
        eventId: event.id,
      };
      return;
    }

    if (outcome.outcome === "failed") {
      // Log so an operator picks it up; still 200 because the
      // ledger row records the failure and retrying via Stripe
      // would just hammer the same broken handler.
      console.warn(
        "[StripeOrderWebhook] domain handler reported failure:",
        JSON.stringify(outcome),
      );
    }

    ctx.response.status = 200;
    ctx.response.body = { received: true, outcome };
  };
}

export function createStripeOrderWebhookRoutes(
  deps: StripeOrderWebhookRouteDeps = {},
): Router {
  const router = new Router();
  router.post(
    "/api/webhooks/stripe/orders",
    createStripeOrderWebhookHandler(deps),
  );
  return router;
}

export const stripeOrderWebhookRoutes = createStripeOrderWebhookRoutes();
