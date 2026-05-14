/**
 * Phase 2 PR 6a — outbox handler that turns
 *   order.payment_requested
 *   order.payment_session_renewed
 * into a queued patient notification.
 *
 * Design notes
 * ------------
 *   - Notification side-effect: we call `sendNotification(patientId,
 *     payload)` which enqueues a job for the Node worker. The worker
 *     handles FCM / WebSocket / DB persistence; this handler stops
 *     at the queue boundary.
 *   - Idempotency: the outbox publisher gives us at-least-once
 *     delivery. The notification queue worker dedupes via the
 *     event id we forward in `data.outboxEventId`, so a replay
 *     does not produce duplicate FCM pushes.
 *   - Failure mode: the handler throws on a missing `patientId`
 *     payload field — that's a publisher bug, not transient.
 *     Anything else (queue down, network blip) we let bubble so
 *     the publisher retries with backoff.
 *   - Single handler for both event types: the body differs only
 *     in the title (lock vs renew). Keeping them in one class
 *     means the registration list stays short and we have one
 *     test fixture to maintain.
 */

import { sendNotification } from "../../notifications/services/notificationService.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "order.payment_requested",
  "order.payment_session_renewed",
]);

export interface PaymentRequestedNotificationHandlerOptions {
  /**
   * Override the actual notification dispatch (used by tests).
   * Defaults to the real `sendNotification` from the notifications
   * module.
   */
  send?: typeof sendNotification;
}

export function createPaymentRequestedNotificationHandler(
  options: PaymentRequestedNotificationHandlerOptions = {},
): OutboxEventHandler {
  const send = options.send ?? sendNotification;

  return {
    name: "payment-requested-notification",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    async handle(record: OutboxRecord): Promise<void> {
      const payload = record.payload ?? {};
      const patientId = stringField(payload.patientId);
      const orderId = stringField(payload.orderId);
      const checkoutUrl = stringField(payload.checkoutUrl);
      const currencyCode = stringField(payload.currencyCode) ?? "EUR";
      const amount = numberField(payload.amount);

      if (!patientId) {
        throw new Error(
          `[paymentRequestedHandler] missing patientId on ${record.eventType} (record ${record.id})`,
        );
      }
      if (!orderId) {
        throw new Error(
          `[paymentRequestedHandler] missing orderId on ${record.eventType} (record ${record.id})`,
        );
      }
      if (!checkoutUrl) {
        throw new Error(
          `[paymentRequestedHandler] missing checkoutUrl on ${record.eventType} (record ${record.id})`,
        );
      }

      const isRenewal = record.eventType === "order.payment_session_renewed";
      const title = isRenewal
        ? "Updated payment link for your prescription"
        : "Payment requested for your prescription";

      const amountStr = amount != null
        ? formatAmount(amount, currencyCode)
        : "your medications";
      const body = isRenewal
        ? `Tap to complete payment of ${amountStr} for your prescription order.`
        : `Your pharmacist has prepared your order. Tap to pay ${amountStr} and confirm delivery.`;

      await send(patientId, {
        category: "order_payment",
        title,
        body,
        priority: "high",
        data: {
          kind: "order.payment_request",
          eventType: record.eventType,
          orderId,
          paymentRecordId: stringField(payload.paymentRecordId) ?? null,
          checkoutUrl,
          amount: amount ?? null,
          currencyCode,
          prescriptionId: stringField(payload.prescriptionId) ?? null,
          pharmacyTenantId: stringField(payload.pharmacyTenantId) ?? null,
          provider: stringField(payload.provider) ?? null,
          expiresAt: stringField(payload.expiresAt) ?? null,
          outboxEventId: record.id,
          correlationId: record.correlationId,
        },
      });
    },
  };
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function stringField(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function numberField(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number.parseFloat(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

/**
 * Format an amount for user-facing notification copy. ISO 4217 +
 * locale-neutral output ("12.50 EUR"). The notification worker is
 * free to re-format using the user's locale.
 */
function formatAmount(amount: number, currencyCode: string): string {
  return `${amount.toFixed(2)} ${currencyCode.toUpperCase()}`;
}
