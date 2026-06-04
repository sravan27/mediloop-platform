/**
 * PR 11 — Lazy factory for ConnectOnboardingService (no Stripe init at import).
 */

import { ConnectOnboardingService } from "./connectOnboardingService.ts";

let cached: ConnectOnboardingService | null = null;

export function defaultConnectOnboardingService(): ConnectOnboardingService {
  if (!cached) {
    cached = new ConnectOnboardingService();
  }
  return cached;
}

/** Test-only — reset cached singleton. */
export function _resetConnectOnboardingServiceForTests(): void {
  cached = null;
}
