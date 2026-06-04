/**
 * Phase 2 PR 6b — Stripe webhook event types.
 *
 * Models the rows of `stripe_webhook_events` (the at-most-once
 * processing ledger from migration_081) and the shapes the payment
 * webhook service exchanges with the route layer.
 *
 * Three things this file deliberately does NOT model:
 *
 *   1. The full Stripe.Event schema. We rely on Stripe's SDK types
 *      at the route boundary and convert to PaymentWebhookInput
 *      before crossing into the service so the service can be
 *      tested without pulling in the Stripe SDK.
 *
 *   2. Outbox event payloads. Those live in
 *      `prescriptions/eventHandlers/` next to their handlers;
 *      `order.paid` / `order.payment_failed` are typed there.
 *
 *   3. Provider-agnostic abstractions. PR 6b is Stripe-only by
 *      scope. When Mollie / Adyen webhooks land, we'll generalise
 *      `stripe_webhook_events` -> `payment_webhook_events` with a
 *      `provider` column (already reserved in migration_081).
 */

/**
 * Lifecycle of a row in `stripe_webhook_events`. See migration_081
 * for the rationale (no `duplicate` state — dup deliveries are
 * caught by the PK and never insert).
 */
export type StripeWebhookEventStatus = "received" | "processed" | "failed";

/**
 * Storage-level shape of a `stripe_webhook_events` row.
 *
 * `rawPayload` is the verified Stripe event body. We keep the
 * whole thing for two reasons:
 *
 *   - operator forensics (we can replay or audit without another
 *     Stripe API call)
 *   - future-proofing (when a new event type lands we don't need
 *     a migration to start handling it; we just teach the service)
 */
export interface StripeWebhookEventRow {
  eventId: string;
  eventType: string;
  provider: "stripe";
  status: StripeWebhookEventStatus;
  rawPayload: Record<string, unknown>;
  attemptCount: number;
  lastError: string | null;
  receivedAt: string;
  processedAt: string | null;
  updatedAt: string;
}

/**
 * Shape the route hands to `PaymentWebhookService.handleEvent`.
 *
 * Mirrors `Stripe.Event` (id, type, data.object) but as a plain
 * object so service tests can fabricate one without the SDK.
 * Signature verification happens in the route — once a value of
 * this shape exists, it is by construction trustworthy.
 */
export interface PaymentWebhookInput {
  eventId: string;
  eventType: string;
  /** The full event envelope, as JSON. Stored in `raw_payload`. */
  rawEvent: Record<string, unknown>;
  /** Convenience: `event.data.object`, the resource the event is about
   *  (Checkout.Session, PaymentIntent, etc.). */
  object: Record<string, unknown>;
}

/**
 * What the service returns to the route. The route maps this to a
 * 200 OK body so Stripe stops retrying — even for events we don't
 * recognise (`outcome: "ignored"`) and for duplicates
 * (`outcome: "duplicate"`).
 *
 * The only path that yields a non-2xx response is signature
 * verification failure, which is handled at the route layer and
 * never produces a `WebhookProcessingOutcome`.
 */
export type WebhookProcessingOutcome =
  | { outcome: "processed"; orderId: string | null; transition: WebhookTransition }
  | { outcome: "duplicate"; eventId: string }
  | { outcome: "ignored"; eventType: string; reason: string }
  | { outcome: "failed"; eventId: string; error: string };

/**
 * What domain transition the service performed (or attempted) for
 * the event. Used by the route's structured-log line and the
 * service tests. `no_op` is the guard-mismatch case — e.g. the
 * order was already paid because a duplicate `payment_intent.succeeded`
 * raced ahead of a `checkout.session.completed`.
 */
export type WebhookTransition =
  | "marked_paid"
  | "marked_payment_failed"
  | "marked_refunded"
  | "marked_chargeback"
  | "no_op";
