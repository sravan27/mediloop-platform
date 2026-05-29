/**
 * PR1 — outbox handler for pharmacy shortage notifications → patient alert.
 *
 * Cautious copy: no medical advice, no alarming language.
 * No cross-pharmacy fan-out in this handler.
 */

import { sendNotification } from "../../notifications/services/notificationService.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "pharmacy.shortage_notification.sent",
]);

export interface PharmacyShortageNotificationHandlerOptions {
  send?: typeof sendNotification;
}

export function createPharmacyShortageNotificationHandler(
  options: PharmacyShortageNotificationHandlerOptions = {},
): OutboxEventHandler {
  const send = options.send ?? sendNotification;

  return {
    name: "pharmacy-shortage-notification",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    async handle(record: OutboxRecord): Promise<void> {
      const payload = record.payload ?? {};
      const patientId = stringField(payload.patientId);
      const notificationId = stringField(payload.notificationId);
      const prescriptionId = stringField(payload.prescriptionId);
      const pharmacyOrderId = stringField(payload.pharmacyOrderId);

      if (!patientId) {
        throw new Error(
          `[pharmacyShortageNotificationHandler] missing patientId (record ${record.id})`,
        );
      }
      if (!notificationId) {
        throw new Error(
          `[pharmacyShortageNotificationHandler] missing notificationId (record ${record.id})`,
        );
      }

      await send(patientId, {
        category: "pharmacy_fulfilment",
        title: "Update from your pharmacy",
        body:
          "Your pharmacy has an update about one item in your prescription. Please review your options.",
        priority: "default",
        data: {
          kind: "pharmacy.shortage_notification",
          eventType: record.eventType,
          notificationId,
          prescriptionId: prescriptionId ?? null,
          pharmacyOrderId: pharmacyOrderId ?? null,
          outboxEventId: record.id,
          correlationId: record.correlationId,
        },
      });
    },
  };
}

function stringField(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}
