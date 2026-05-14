/**
 * Phase 2 PR 6a — singleton factory for OrderPaymentService.
 *
 * Lives in a separate file so the service module itself stays
 * trivially constructable (no env-var I/O at import). The factory
 * lazily wires the Stripe SDK when `defaultOrderPaymentService()`
 * is first called.
 *
 * Tests construct OrderPaymentService directly with a mock provider
 * and never hit this file.
 */

import Stripe from "https://esm.sh/stripe@14.21.0";
import {
  StripePaymentProvider,
  type StripeCheckoutClient,
  type StripeCheckoutSession,
} from "./stripePaymentProvider.ts";
import { OrderPaymentService } from "./orderPaymentService.ts";

export { OrderPaymentService } from "./orderPaymentService.ts";

let cached: OrderPaymentService | null = null;

/**
 * Returns the process-wide OrderPaymentService singleton. On first
 * invocation, instantiates the Stripe SDK from STRIPE_SECRET_KEY
 * and wraps `stripe.checkout.sessions` in our minimal
 * StripeCheckoutClient interface.
 *
 * The SDK and our interface are nearly identical, but we wrap
 * rather than cast so we don't pull Stripe's full type surface
 * into the service file.
 */
export function defaultOrderPaymentService(): OrderPaymentService {
  if (cached) return cached;

  const secret = Deno.env.get("STRIPE_SECRET_KEY");
  if (!secret) {
    throw new Error(
      "defaultOrderPaymentService: STRIPE_SECRET_KEY is not set",
    );
  }
  const stripe = new Stripe(secret, {
    apiVersion: "2023-10-16",
    httpClient: Stripe.createFetchHttpClient(),
  });
  const checkoutClient: StripeCheckoutClient = {
    async create(params, options) {
      // Stripe's SDK accepts `idempotencyKey` directly inside the
      // options object. Cast through `unknown` because the SDK
      // typings expect a fully-typed CreateParams; our adapter
      // only passes the fields it builds.
      const session = await stripe.checkout.sessions.create(
        params as unknown as Stripe.Checkout.SessionCreateParams,
        options as Stripe.RequestOptions | undefined,
      );
      const normalised: StripeCheckoutSession = {
        id: session.id,
        url: session.url ?? null,
        expires_at: typeof session.expires_at === "number"
          ? session.expires_at
          : null,
        status: session.status ?? null,
      };
      return normalised;
    },
  };
  const provider = new StripePaymentProvider(checkoutClient);
  cached = new OrderPaymentService(provider);
  return cached;
}

/**
 * Test-only — reset the cached singleton. Not exported from any
 * production code path; tests reach for it via direct import.
 */
export function _resetOrderPaymentServiceForTests(): void {
  cached = null;
}
