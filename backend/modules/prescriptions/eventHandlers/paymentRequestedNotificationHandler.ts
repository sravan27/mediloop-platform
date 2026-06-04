/**
 * Phase 2 PR 6a — outbox handler: in-app notification + email with Stripe
 * checkout link (no SMS).
 *
 * In-app delivery uses `persistNotificationAndPush` (same path as prescription
 * document alerts) so the patient bell works without the Node BullMQ worker.
 */

import { resolvePersonalHealthNotificationScope } from "../../notifications/services/patientPersonalHealthScope.ts";
import { persistNotificationAndPush } from "../../notifications/services/persistNotificationAndPush.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { isUndefinedTableError } from "../../../shared/utils/postgresSchemaErrors.ts";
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
  persist?: typeof persistNotificationAndPush;
  resolveScope?: typeof resolvePersonalHealthNotificationScope;
  sendEmail?: typeof emailService.sendPharmacyOrderPaymentEmail;
}

export function createPaymentRequestedNotificationHandler(
  options: PaymentRequestedNotificationHandlerOptions = {},
): OutboxEventHandler {
  const persist = options.persist ?? persistNotificationAndPush;
  const resolveScope = options.resolveScope ??
    resolvePersonalHealthNotificationScope;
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

      const scope = await resolveScope(patientId);
      if (!scope) {
        throw new Error(
          `[paymentRequestedHandler] no personal_health scope for patient ${patientId} (record ${record.id})`,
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

      const notificationData = {
        type: "order.payment_request",
        kind: "order.payment_request",
        category: "order_payment",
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
        recipient: "patient",
      };

      const existingId = await findExistingInAppNotification(
        patientId,
        record.id,
      );
      if (existingId) {
        console.info(
          `[paymentRequestedHandler] in-app already delivered (${existingId}) — skipping duplicate (record ${record.id})`,
        );
      } else {
        const persisted = await persist({
          recipientUserId: patientId,
          title,
          body,
          data: notificationData,
          event_type: record.eventType,
          scope,
          priority: "high",
          contains_sensitive_health_data: true,
        });

        if (!persisted.id) {
          throw new Error(
            `[paymentRequestedHandler] failed to persist in-app notification (record ${record.id})`,
          );
        }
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
        console.warn(
          `[paymentRequestedHandler] payment email failed — in-app notification kept (record ${record.id})`,
        );
      }
    },
  };
}

async function findExistingInAppNotification(
  patientId: string,
  outboxEventId: string,
): Promise<string | null> {
  try {
    const result = await postgresService.query(
      `SELECT id::text AS id
         FROM public.notifications
        WHERE user_id = $1::uuid
          AND data->>'outboxEventId' = $2
        LIMIT 1`,
      [patientId, outboxEventId],
    );
    const id = result.rows[0]?.id;
    return typeof id === "string" && id.length > 0 ? id : null;
  } catch (err) {
    if (isUndefinedTableError(err)) return null;
    throw err;
  }
}

async function loadPatientEmail(patientId: string): Promise<string | null> {
  try {
    const result = await postgresService.query(
      `SELECT email FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [patientId],
    );
    const email = result.rows[0]?.email;
    return typeof email === "string" && email.trim()
      ? email.trim()
      : null;
  } catch (err) {
    if (isUndefinedTableError(err)) return null;
    throw err;
  }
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
