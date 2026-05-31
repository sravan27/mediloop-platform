/**
 * Outbox handler — prescription signed and routed-to-pharmacy notifications.
 *
 *   prescription.signed              → patient only
 *   prescription.routed_to_pharmacy    → patient + pharmacy (topic fan-out)
 *
 * Copy includes the prescription kind (normal/secure, one-off/recurring)
 * but never medication names or doses.
 */

import {
  sendNotification,
  sendToTopic,
} from "../../notifications/services/notificationService.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";
import { formatPrescriptionKindLabel } from "../services/prescriptionNotificationCopy.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "prescription.signed",
  "prescription.routed_to_pharmacy",
]);

export interface PrescriptionLifecycleNotificationHandlerOptions {
  send?: typeof sendNotification;
  sendToTopic?: typeof sendToTopic;
}

interface LifecyclePayload {
  patientId: string;
  prescriptionId: string;
  prescriptionType: string | null;
  recurrenceType: string | null;
  pharmacyTenantId: string | null;
  inboxId: string | null;
  routedByRole: string | null;
}

function stringField(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function requireString(
  v: unknown,
  field: string,
  record: OutboxRecord,
): string {
  const s = stringField(v);
  if (!s) {
    throw new Error(
      `[prescription-lifecycle-notification] missing ${field} on ${record.eventType} (record ${record.id})`,
    );
  }
  return s;
}

function parsePayload(record: OutboxRecord): LifecyclePayload {
  const p = record.payload ?? {};
  const meta = record.metadata ?? {};
  return {
    patientId: requireString(p.patientId, "patientId", record),
    prescriptionId: requireString(
      p.prescriptionId ?? record.aggregateId,
      "prescriptionId",
      record,
    ),
    prescriptionType: stringField(p.prescriptionType) ?? null,
    recurrenceType: stringField(p.recurrenceType) ?? null,
    pharmacyTenantId: stringField(p.pharmacyTenantId) ?? null,
    inboxId: stringField(p.inboxId) ?? null,
    routedByRole: stringField(meta.routedByRole) ?? null,
  };
}

function baseData(
  record: OutboxRecord,
  parsed: LifecyclePayload,
  recipient: "patient" | "pharmacy",
  kind: string,
): Record<string, unknown> {
  return {
    type: kind,
    kind,
    eventType: record.eventType,
    recipient,
    prescriptionId: parsed.prescriptionId,
    prescriptionType: parsed.prescriptionType,
    recurrenceType: parsed.recurrenceType,
    pharmacyTenantId: parsed.pharmacyTenantId,
    inboxId: parsed.inboxId,
    routedByRole: parsed.routedByRole,
    outboxEventId: record.id,
    correlationId: record.correlationId,
  };
}

async function notifySigned(
  record: OutboxRecord,
  parsed: LifecyclePayload,
  send: typeof sendNotification,
): Promise<void> {
  const kindLabel = formatPrescriptionKindLabel(parsed);

  await send(parsed.patientId, {
    category: "prescription",
    title: "New prescription available",
    body:
      `Your doctor sent you a ${kindLabel}. Open it in My prescriptions when you are ready.`,
    priority: "high",
    data: baseData(record, parsed, "patient", "prescription.signed"),
  });
}

async function notifyRoutedToPharmacy(
  record: OutboxRecord,
  parsed: LifecyclePayload,
  send: typeof sendNotification,
  sendTopic: typeof sendToTopic,
): Promise<void> {
  if (!parsed.pharmacyTenantId) {
    throw new Error(
      `[prescription-lifecycle-notification] missing pharmacyTenantId on ${record.eventType} (record ${record.id})`,
    );
  }
  if (!parsed.inboxId) {
    throw new Error(
      `[prescription-lifecycle-notification] missing inboxId on ${record.eventType} (record ${record.id})`,
    );
  }

  const kindLabel = formatPrescriptionKindLabel(parsed);
  const prescriberRouted = parsed.routedByRole === "doctor" ||
    parsed.routedByRole === "veterinarian" ||
    parsed.routedByRole === "cabinet_owner" ||
    parsed.routedByRole === "doctor_owner";

  const patientTitle = prescriberRouted
    ? "Prescription sent to your pharmacy"
    : "Prescription sent to pharmacy";
  const patientBody = prescriberRouted
    ? `Your doctor sent your ${kindLabel} to your pharmacy for fulfilment.`
    : `Your ${kindLabel} is now with your pharmacy for fulfilment.`;

  await send(parsed.patientId, {
    category: "prescription",
    title: patientTitle,
    body: patientBody,
    priority: "high",
    data: baseData(
      record,
      parsed,
      "patient",
      "prescription.routed_to_pharmacy",
    ),
  });

  await sendTopic(`pharmacy_id_${parsed.pharmacyTenantId}`, {
    category: "prescription",
    title: "New prescription in your inbox",
    body:
      `A ${kindLabel} has been routed to your pharmacy. Open the inbox to review and prepare it.`,
    priority: "high",
    data: baseData(
      record,
      parsed,
      "pharmacy",
      "prescription.routed_to_pharmacy",
    ),
  });
}

export function createPrescriptionLifecycleNotificationHandler(
  options: PrescriptionLifecycleNotificationHandlerOptions = {},
): OutboxEventHandler {
  const send = options.send ?? sendNotification;
  const sendTopic = options.sendToTopic ?? sendToTopic;

  return {
    name: "prescription-lifecycle-notification",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    async handle(record: OutboxRecord): Promise<void> {
      const parsed = parsePayload(record);

      switch (record.eventType) {
        case "prescription.signed":
          await notifySigned(record, parsed, send);
          return;
        case "prescription.routed_to_pharmacy":
          await notifyRoutedToPharmacy(record, parsed, send, sendTopic);
          return;
        default:
          return;
      }
    },
  };
}
