/**
 * Phase 2 PR 6b — singleton factory for PaymentWebhookService.
 *
 * Mirrors orderPaymentServiceFactory.ts (PR 6a): the service module
 * itself stays trivially constructable, and any env-driven wiring
 * happens here so tests can import and instantiate the service
 * with mock dependencies without triggering env-var lookups at
 * import time.
 *
 * PR 6b's service has no external SDK dependency at construction
 * time (Stripe signature verification happens in the route, not in
 * the service), so the factory is currently zero-config: it just
 * caches a single instance built with default repository
 * implementations. The shape is preserved as a factory so we have
 * an obvious extension point for future config (e.g. swapping the
 * outbox sink to a different store for self-hosted deployments).
 */

import { PaymentWebhookService } from "./paymentWebhookService.ts";

export { PaymentWebhookService } from "./paymentWebhookService.ts";

let cached: PaymentWebhookService | null = null;

export function defaultPaymentWebhookService(): PaymentWebhookService {
  if (cached) return cached;
  cached = new PaymentWebhookService();
  return cached;
}

/**
 * Test-only — reset the cached singleton. Routes/services that
 * lazy-resolve via `defaultPaymentWebhookService()` in production
 * call this in test setup/teardown to inject a mock service.
 */
export function _resetPaymentWebhookServiceForTests(): void {
  cached = null;
}
