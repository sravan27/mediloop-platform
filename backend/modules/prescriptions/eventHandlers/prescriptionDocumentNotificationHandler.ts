import { sendNotification } from "../../notifications/services/notificationService.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "prescription.doctor_attested",
  "prescription.doctor_attestation_declined",
]);

export interface PrescriptionDocumentNotificationHandlerOptions {
  send?: typeof sendNotification;
}

export function createPrescriptionDocumentNotificationHandler(
  options: PrescriptionDocumentNotificationHandlerOptions = {},
): OutboxEventHandler {
  const dispatch = options.send ?? sendNotification;

  return {
    name: "prescription-document-notification",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    async handle(record: OutboxRecord): Promise<void> {
      const patientId = String(record.payload.patientId ?? "");
      const documentId = String(record.payload.prescriptionDocumentId ?? "");
      if (!patientId || !documentId) {
        throw new Error(
          `[prescription-document-notification] missing patientId or prescriptionDocumentId on ${record.id}`,
        );
      }

      if (record.eventType === "prescription.doctor_attested") {
        await dispatch(patientId, {
          category: "prescription_document",
          title: "Doctor attestation received",
          body: "Your doctor confirmed the uploaded prescription via Mediloop.",
          data: {
            prescriptionDocumentId: documentId,
            outboxEventId: record.id,
            eventType: record.eventType,
          },
        });
        return;
      }

      await dispatch(patientId, {
        category: "prescription_document",
        title: "Doctor declined attestation",
        body: "The doctor declined to attest your uploaded prescription. You can continue without attestation or contact your pharmacy.",
        data: {
          prescriptionDocumentId: documentId,
          outboxEventId: record.id,
          eventType: record.eventType,
        },
      });
    },
  };
}
