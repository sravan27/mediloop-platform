/** PR 2 — Stripe Connect feature gate (default off). */

export function isStripeConnectEnabled(): boolean {
  const v = (Deno.env.get("STRIPE_CONNECT_ENABLED") ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

export function assertStripeConnectEnabled(): void {
  if (!isStripeConnectEnabled()) {
    throw new ConnectFeatureDisabledError();
  }
}

export class ConnectFeatureDisabledError extends Error {
  readonly code = "stripe_connect_disabled";

  constructor() {
    super(
      "Stripe Connect payout setup is not enabled on this environment.",
    );
    this.name = "ConnectFeatureDisabledError";
  }
}
