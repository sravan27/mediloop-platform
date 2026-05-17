/**
 * Webhook Routes
 * Handles incoming webhooks from external services (Stripe, etc.)
 */

import { Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { stripeService } from "../services/stripeService.ts";
import { addStripeWebhookJob } from "../queues/stripeQueue.ts";
import { JobPriority } from "../../../shared/queues/config.ts";

const router = new Router();

export interface StripeSubscriptionWebhookDeps {
  constructWebhookEvent?: typeof stripeService.constructWebhookEvent;
  addStripeWebhookJob?: typeof addStripeWebhookJob;
}

/**
 * Stripe Webhook Handler
 * POST /api/webhooks/stripe
 *
 * Receives webhooks from Stripe and adds them to BullMQ queue for processing
 * Returns 200 immediately to Stripe (processing happens async in worker)
 */
export async function stripeSubscriptionWebhookHandler(
  ctx: import("https://deno.land/x/oak@v12.6.1/mod.ts").Context,
  deps: StripeSubscriptionWebhookDeps = {},
): Promise<void> {
  const signature = ctx.request.headers.get("stripe-signature");

  if (!signature) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Missing stripe-signature header" };
    return;
  }

  const constructEvent = deps.constructWebhookEvent ??
    stripeService.constructWebhookEvent.bind(stripeService);
  const enqueue = deps.addStripeWebhookJob ?? addStripeWebhookJob;

  try {
    const body = await ctx.request.body({ type: "text" }).value;
    const event = await constructEvent({ body, signature });

    console.log(`📨 Stripe webhook received: ${event.type} (${event.id})`);

    await enqueue(
      {
        eventId: event.id,
        eventType: event.type,
        data: event.data.object as Record<string, unknown>,
        timestamp: new Date().toISOString(),
      },
      JobPriority.CRITICAL,
    );

    ctx.response.status = 200;
    ctx.response.body = { received: true };

    console.log(
      `✅ Webhook queued for processing: ${event.type} (${event.id})`,
    );
  } catch (error) {
    console.error("❌ Webhook processing error:", error);
    const message = error instanceof Error ? error.message : String(error);

    if (message.includes("verification failed")) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Webhook verification failed" };
    } else {
      ctx.response.status = 500;
      ctx.response.body = { error: "Internal server error" };
    }
  }
}

router.post("/api/webhooks/stripe", (ctx) =>
  stripeSubscriptionWebhookHandler(ctx));

/**
 * Health check for webhook endpoint
 * GET /api/webhooks/health
 */
router.get("/api/webhooks/health", (ctx) => {
  ctx.response.status = 200;
  ctx.response.body = {
    status: "healthy",
    timestamp: new Date().toISOString(),
  };
});

export default router;
