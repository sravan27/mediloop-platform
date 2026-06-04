/**
 * PR 11 — Lazy Stripe SDK client (no import-time initialization).
 */

import Stripe from "https://esm.sh/stripe@14.21.0";

let cached: Stripe | null = null;

export function isStripeSecretKeyConfigured(): boolean {
  return Boolean((Deno.env.get("STRIPE_SECRET_KEY") ?? "").trim());
}

export function getStripeSdk(): Stripe {
  if (cached) return cached;

  const key = Deno.env.get("STRIPE_SECRET_KEY")?.trim();
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }

  cached = new Stripe(key, {
    apiVersion: "2023-10-16",
    httpClient: Stripe.createFetchHttpClient(),
  });
  return cached;
}

/** Test-only — reset cached SDK between test cases. */
export function _resetStripeSdkForTests(): void {
  cached = null;
}
