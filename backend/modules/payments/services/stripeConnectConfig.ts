/** PR 2 / PR 11 — Stripe Connect feature gate (default off). */

import { isStripeConnectEnabled as readConnectFlag } from "./stripePaymentEnv.ts";

export function isStripeConnectEnabled(): boolean {
  return readConnectFlag();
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
