/**
 * Phase 2 PR 6a — outbox handler: in-app notification + email with Stripe
 * checkout link (no SMS).
 */

import { sendNotification } from "../../notifications/services/notificationService.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { emailService } from "../../../shared/services/emailService.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "order.payment_requested",
  "order.payment_session_renewed",
]);

export interface PaymentRequestedNotificationHandlerOptions {
  send?: typeof sendNotification;
  sendEmail?: typeof emailService.sendPharmacyOrderPaymentEmail;
}

export function createPaymentRequestedNotificationHandler(
  options: PaymentRequestedNotificationHandlerOptions = {},
): OutboxEventHandler {
  const send = options.send ?? sendNotification;
  const sendEmail = options.sendEmail ??
    emailService.sendPharmacyOrderPaymentEmail.bind(emailService);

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

      const notificationResult = await send(patientId, {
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

      if (!notificationResult.success) {
        throw new Error(
          `[paymentRequestedHandler] notification queue failed (record ${record.id}): ${
            notificationResult.error ?? "unknown error"
          }`,
        );
      }

      const patientEmail = await loadPatientEmail(patientId);
      if (!patientEmail) {
        console.warn(
          `[paymentRequestedHandler] no patient email — in-app only (record ${record.id})`,
        );
        return;
      }

      const emailed = await sendEmail({
        email: patientEmail,
        checkoutUrl,
        orderId,
        amountLabel: amount != null ? formatAmount(amount, currencyCode) : null,
        isRenewal,
      });
      if (!emailed) {
        throw new Error(
          `[paymentRequestedHandler] failed to send payment email (record ${record.id})`,
        );
      }
    },
  };
}

async function loadPatientEmail(patientId: string): Promise<string | null> {
  const result = await postgresService.query(
    `SELECT email FROM auth.users WHERE id = $1::uuid LIMIT 1`,
    [patientId],
  );
  const email = result.rows[0]?.email;
  return typeof email === "string" && email.trim()
    ? email.trim()
    : null;
}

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

function formatAmount(amount: number, currencyCode: string): string {
  return `${amount.toFixed(2)} ${currencyCode.toUpperCase()}`;
}
