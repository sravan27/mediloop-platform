import { resolvePersonalHealthNotificationScope } from "../../notifications/services/patientPersonalHealthScope.ts";
import { persistNotificationAndPush } from "../../notifications/services/persistNotificationAndPush.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "prescription.doctor_attested",
  "prescription.doctor_attestation_declined",
]);

export interface PrescriptionDocumentNotificationHandlerOptions {
  persist?: typeof persistNotificationAndPush;
  resolveScope?: typeof resolvePersonalHealthNotificationScope;
}

export function createPrescriptionDocumentNotificationHandler(
  options: PrescriptionDocumentNotificationHandlerOptions = {},
): OutboxEventHandler {
  const persist = options.persist ?? persistNotificationAndPush;
  const resolveScope = options.resolveScope ??
    resolvePersonalHealthNotificationScope;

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

      const scope = await resolveScope(patientId);
      if (!scope) {
        console.warn(
          "[prescription-document-notification] no personal_health scope for patient",
          patientId,
        );
        return;
      }

      if (record.eventType === "prescription.doctor_attested") {
        await persist({
          recipientUserId: patientId,
          title: "Doctor confirmed your prescription",
          body:
            "Your doctor confirmed the uploaded prescription via Mediloop. You can now send it to your pharmacy.",
          data: {
            type: "prescription.doctor_attested",
            prescriptionDocumentId: documentId,
            outboxEventId: record.id,
            eventType: record.eventType,
            recipient: "patient",
          },
          event_type: "prescription.doctor_attested",
          scope,
          contains_sensitive_health_data: true,
        });
        return;
      }

      await persist({
        recipientUserId: patientId,
        title: "Doctor declined attestation",
        body:
          "The doctor declined to attest your uploaded prescription. You can continue without attestation or contact your pharmacy.",
        data: {
          type: "prescription.doctor_attestation_declined",
          prescriptionDocumentId: documentId,
          outboxEventId: record.id,
          eventType: record.eventType,
          recipient: "patient",
        },
        event_type: "prescription.doctor_attestation_declined",
        scope,
        contains_sensitive_health_data: true,
      });
    },
  };
}
