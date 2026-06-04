import Stripe from "https://esm.sh/stripe@14.21.0";
import { getStripeSdk } from "../../payments/services/stripeSdkClient.ts";
import type {
  MarketplaceStripeCheckoutClient,
  MarketplaceStripeCheckoutSession,
} from "./marketplaceStripeCheckoutProvider.ts";

function mapSession(session: Stripe.Checkout.Session): MarketplaceStripeCheckoutSession {
  return {
    id: session.id,
    url: session.url,
    expires_at: session.expires_at,
    status: session.status,
    payment_intent: typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null,
  };
}

export function defaultMarketplaceStripeCheckoutClient(): MarketplaceStripeCheckoutClient {
  const stripe = getStripeSdk();
  return {
    async create(params, options) {
      const session = await stripe.checkout.sessions.create(
        params as Stripe.Checkout.SessionCreateParams,
        options as Stripe.RequestOptions | undefined,
      );
      return mapSession(session);
    },
    async retrieve(sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      return mapSession(session);
    },
  };
}
