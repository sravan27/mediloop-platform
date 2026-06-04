/**
 * Stripe Connect webhook — account.updated sync.
 */

import { type Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import {
  ConnectOnboardingService,
} from "../services/connectOnboardingService.ts";
import { defaultConnectOnboardingService } from "../services/connectOnboardingServiceFactory.ts";
import { getStripeSdk } from "../services/stripeSdkClient.ts";

const router = new Router();

export type StripeConnectSignatureVerifier = (
  rawBody: string,
  signature: string,
) => Stripe.Event;

function defaultVerifier(): StripeConnectSignatureVerifier {
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET_CONNECT");
  if (!secret) {
    return () => {
      throw new Error(
        "Webhook verification failed: STRIPE_WEBHOOK_SECRET_CONNECT is not set",
      );
    };
  }
  return (rawBody, signature) =>
    getStripeSdk().webhooks.constructEvent(rawBody, signature, secret);
}

export function createStripeConnectWebhookHandler(deps: {
  service?: ConnectOnboardingService;
  verify?: StripeConnectSignatureVerifier;
} = {}) {
  const verify = deps.verify ?? defaultVerifier();

  return async (ctx: Context) => {
    const signature = ctx.request.headers.get("stripe-signature");
    if (!signature) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Missing stripe-signature header" };
      return;
    }

    const rawBody = await ctx.request.body({ type: "text" }).value;

    let event: Stripe.Event;
    try {
      event = verify(rawBody, signature);
    } catch (err) {
      console.warn("[StripeConnectWebhook] verification failed", err);
      ctx.response.status = 400;
      ctx.response.body = { error: "Webhook verification failed" };
      return;
    }

    if (event.type === "account.updated") {
      const account = event.data.object as Stripe.Account;
      const service = deps.service ?? defaultConnectOnboardingService();
      try {
        await service.syncByStripeAccountId(account.id);
      } catch (err) {
        console.error("[StripeConnectWebhook] sync failed", err);
      }
    }

    ctx.response.status = 200;
    ctx.response.body = { received: true, type: event.type };
  };
}

router.post(
  "/api/webhooks/stripe/connect",
  createStripeConnectWebhookHandler(),
);

export const stripeConnectWebhookRoutes = router;
