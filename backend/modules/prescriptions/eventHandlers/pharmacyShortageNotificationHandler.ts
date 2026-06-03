/**
 * PR1 — outbox handler for pharmacy shortage notifications.
 *
 * Patient alert is delivered via clinical direct message (see
 * postPharmacyShortageDirectMessage at API time). This handler is a
 * no-op ack so outbox rows still complete and audit hooks stay wired.
 */

import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "pharmacy.shortage_notification.sent",
]);

export function createPharmacyShortageNotificationHandler(): OutboxEventHandler {
  return {
    name: "pharmacy-shortage-notification",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    async handle(record: OutboxRecord): Promise<void> {
      console.info(
        "[pharmacy-shortage-notification] patient notified via clinical DM",
        { notificationId: record.payload?.notificationId, recordId: record.id },
      );
    },
  };
}
