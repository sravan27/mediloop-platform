/**
 * PR3 — outbox handler for pharmacy shortage transfer requests.
 *
 * Notifies target pharmacy (topic), patient (accept/reject), and source
 * pharmacy (informational on confirm). No prescription line details in
 * push body copy.
 */

import {
  sendNotification,
  sendToTopic,
} from "../../notifications/services/notificationService.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "pharmacy.transfer_request.confirmed_by_patient",
  "pharmacy.transfer_request.sent_to_target_pharmacy",
  "pharmacy.transfer_request.accepted",
  "pharmacy.transfer_request.rejected",
]);

export interface PharmacyTransferRequestNotificationHandlerOptions {
  send?: typeof sendNotification;
  sendToTopic?: typeof sendToTopic;
}

export function createPharmacyTransferRequestNotificationHandler(
  options: PharmacyTransferRequestNotificationHandlerOptions = {},
): OutboxEventHandler {
  const send = options.send ?? sendNotification;
  const sendTopic = options.sendToTopic ?? sendToTopic;

  return {
    name: "pharmacy-transfer-request-notification",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    async handle(record: OutboxRecord): Promise<void> {
      const payload = record.payload ?? {};
      const transferRequestId = stringField(payload.transferRequestId);
      const patientId = stringField(payload.patientId);
      const targetPharmacyTenantId = stringField(payload.targetPharmacyTenantId);
      const sourcePharmacyTenantId = stringField(payload.sourcePharmacyTenantId);
      const prescriptionId = stringField(payload.prescriptionId);
      const targetInboxId = stringField(payload.targetInboxId);

      if (!transferRequestId) {
        throw new Error(
          `[pharmacyTransferRequestNotificationHandler] missing transferRequestId (record ${record.id})`,
        );
      }

      switch (record.eventType) {
        case "pharmacy.transfer_request.sent_to_target_pharmacy": {
          if (!targetPharmacyTenantId) {
            throw new Error(
              `[pharmacyTransferRequestNotificationHandler] missing targetPharmacyTenantId (record ${record.id})`,
            );
          }
          await sendTopic(`pharmacy_id_${targetPharmacyTenantId}`, {
            category: "pharmacy_fulfilment",
            title: "New transfer request",
            body:
              "A patient confirmed transfer of remaining prescription items to your pharmacy.",
            priority: "default",
            data: {
              kind: "pharmacy.transfer_request",
              eventType: record.eventType,
              transferRequestId,
              prescriptionId: prescriptionId ?? null,
              targetInboxId: targetInboxId ?? null,
            },
          });
          break;
        }
        case "pharmacy.transfer_request.confirmed_by_patient": {
          if (sourcePharmacyTenantId) {
            await sendTopic(`pharmacy_id_${sourcePharmacyTenantId}`, {
              category: "pharmacy_fulfilment",
              title: "Patient transfer request",
              body:
                "The patient requested transfer of remaining items to another Mediloop pharmacy.",
              priority: "default",
              data: {
                kind: "pharmacy.transfer_request",
                eventType: record.eventType,
                transferRequestId,
                prescriptionId: prescriptionId ?? null,
              },
            });
          }
          break;
        }
        case "pharmacy.transfer_request.accepted": {
          if (!patientId) {
            throw new Error(
              `[pharmacyTransferRequestNotificationHandler] missing patientId (record ${record.id})`,
            );
          }
          await send(patientId, {
            category: "pharmacy_fulfilment",
            title: "Transfer accepted",
            body:
              "Your chosen pharmacy accepted the transfer request for your remaining items.",
            priority: "default",
            data: {
              kind: "pharmacy.transfer_request",
              eventType: record.eventType,
              transferRequestId,
              prescriptionId: prescriptionId ?? null,
            },
          });
          break;
        }
        case "pharmacy.transfer_request.rejected": {
          if (!patientId) {
            throw new Error(
              `[pharmacyTransferRequestNotificationHandler] missing patientId (record ${record.id})`,
            );
          }
          await send(patientId, {
            category: "pharmacy_fulfilment",
            title: "Transfer declined",
            body:
              "Your chosen pharmacy could not accept the transfer request. You can select another pharmacy.",
            priority: "default",
            data: {
              kind: "pharmacy.transfer_request",
              eventType: record.eventType,
              transferRequestId,
              prescriptionId: prescriptionId ?? null,
            },
          });
          break;
        }
      }
    },
  };
}

function stringField(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s || null;
}
