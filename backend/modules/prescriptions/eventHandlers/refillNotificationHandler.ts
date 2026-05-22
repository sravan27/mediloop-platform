/**
 * Phase 2 PR 10 — outbox handler that turns refill-lifecycle events
 * into queued notifications for the right audience.
 *
 * Subscribes to:
 *   - refill.reminder_due          → patient + prescriber (one event,
 *                                    dual audience — Choice B)
 *   - refill.request_created       → patient + prescriber (explicit
 *                                    patient-initiated request)
 *   - refill.approved              → patient
 *   - refill.rejected              → patient
 *   - refill.sent_to_pharmacy      → patient + pharmacy (topic
 *                                    broadcast to all subscribed
 *                                    pharmacists of the tenant)
 *
 * Pharmacy fan-out (Choice 2.A): the pharmacy is reached via
 * `sendToTopic("pharmacy_id_<pharmacyTenantId>", ...)` which matches
 * the auto-subscription pattern in `notifications/topicService.ts`.
 * All active pharmacist memberships of the tenant receive the push.
 *
 * Body & data policy
 * ------------------
 *   - No medical details. Never emit medication name, dose,
 *     frequency, prescribed quantity, instructions, dispense
 *     instructions, animal name, etc. — only safe references:
 *     `refillRequestId`, `recurringPlanId`, `prescriptionId`,
 *     `pharmacyTenantId` (when relevant), `prescriberType`
 *     (`doctor`/`veterinarian`), `cycleType`, `triggeredBy`,
 *     `planRefillsRemaining` (a small integer, non-identifying).
 *   - The doctor rejection `reason` may contain clinical context;
 *     we put it in the in-app `data` bag (UI can render on a detail
 *     screen) but never in the push `body`.
 *
 * Idempotency
 * -----------
 *   Stateless handler. Each enqueue carries `outboxEventId` (plus a
 *   `recipient` discriminator for events with multiple audiences),
 *   so the notification worker can dedupe persistent rows. Bullmq
 *   itself does not dedupe job IDs here — matches the existing
 *   payment-requested handler behaviour.
 *
 * Failure modes
 * -------------
 *   - Missing required IDs → `Error` (publisher will retry; the
 *     missing field is logged for ops). Treated as permanent if it
 *     never appears.
 *   - Missing prescriber for prescriber-targeted events → throw.
 *   - Missing pharmacyTenantId on refill.sent_to_pharmacy → throw.
 *   - Per-recipient send failure → the whole handler throws and the
 *     publisher retries. Any already-sent recipients re-receive a
 *     duplicate FCM job; the worker dedupes the DB row.
 */

import {
  sendNotification,
  sendToTopic,
} from "../../notifications/services/notificationService.ts";
import { patientRefillReminderPreferencesService } from "../services/patientRefillReminderPreferencesService.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { smsService } from "../../../shared/services/smsService.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "refill.reminder_due",
  "refill.request_created",
  "refill.approved",
  "refill.rejected",
  "refill.sent_to_pharmacy",
]);

export interface RefillNotificationHandlerOptions {
  /** Override the per-user dispatch (used by tests). */
  send?: typeof sendNotification;
  /** Override the topic broadcast (used by tests). */
  sendToTopic?: typeof sendToTopic;
}

interface RefillPayload {
  reminderSweep?: boolean;
  refillRequestId: string | null;
  recurringPlanId: string | null;
  prescriptionId: string | null;
  patientId: string | null;
  prescriberUserId: string | null;
  prescriberType: string | null;
  professionalTenantId: string | null;
  pharmacyTenantId: string | null;
  triggeredBy: string | null;
  cycleType: string | null;
  planRefillsRemaining: number | null;
  rejectionReason: string | null;
  manualReviewRequired?: boolean;
}

function parsePayload(record: OutboxRecord): RefillPayload {
  const p = record.payload ?? {};
  const reminderSweep = p.reminderSweep === true;
  const refillRequestId = reminderSweep
    ? stringField(p.refillRequestId) ?? null
    : requireString(p.refillRequestId, "refillRequestId", record);
  return {
    reminderSweep,
    refillRequestId,
    recurringPlanId: stringField(p.recurringPlanId) ?? null,
    prescriptionId: stringField(p.prescriptionId) ?? null,
    patientId: stringField(p.patientId) ?? null,
    prescriberUserId: stringField(p.prescriberUserId) ?? null,
    prescriberType: stringField(p.prescriberType) ?? null,
    professionalTenantId: stringField(p.professionalTenantId) ?? null,
    pharmacyTenantId: stringField(p.pharmacyTenantId) ?? null,
    triggeredBy: stringField(p.triggeredBy) ?? null,
    cycleType: stringField(p.cycleType) ?? null,
    planRefillsRemaining: numberField(p.planRefillsRemaining) ?? null,
    rejectionReason: stringField(p.reason) ?? null,
    manualReviewRequired: p.manualReviewRequired === true,
  };
}

interface NotificationData {
  kind: string;
  eventType: string;
  recipient: "patient" | "prescriber" | "pharmacy";
  refillRequestId: string | null;
  recurringPlanId: string | null;
  prescriptionId: string | null;
  pharmacyTenantId: string | null;
  prescriberType: string | null;
  cycleType: string | null;
  triggeredBy: string | null;
  planRefillsRemaining: number | null;
  rejectionReason: string | null;
  outboxEventId: string;
  correlationId: string | null;
  /** Dashboard deep link when present (scheduling sweep). */
  screenPath?: string | null;
  manualReviewRequired?: boolean;
}

function baseData(
  record: OutboxRecord,
  parsed: RefillPayload,
  recipient: NotificationData["recipient"],
  kind: string,
  extras: Partial<Pick<NotificationData, "screenPath" | "manualReviewRequired">> = {},
): NotificationData {
  return {
    kind,
    eventType: record.eventType,
    recipient,
    refillRequestId: parsed.refillRequestId,
    recurringPlanId: parsed.recurringPlanId,
    prescriptionId: parsed.prescriptionId,
    pharmacyTenantId: parsed.pharmacyTenantId,
    prescriberType: parsed.prescriberType,
    cycleType: parsed.cycleType,
    triggeredBy: parsed.triggeredBy,
    planRefillsRemaining: parsed.planRefillsRemaining,
    rejectionReason: parsed.rejectionReason,
    outboxEventId: record.id,
    correlationId: record.correlationId,
    ...extras,
  };
}

export function createRefillNotificationHandler(
  options: RefillNotificationHandlerOptions = {},
): OutboxEventHandler {
  const send = options.send ?? sendNotification;
  const sendTopic = options.sendToTopic ?? sendToTopic;

  return {
    name: "refill-notification",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    async handle(record: OutboxRecord): Promise<void> {
      const parsed = parsePayload(record);

      switch (record.eventType) {
        case "refill.reminder_due":
          await notifyReminderDue(record, parsed, send);
          return;
        case "refill.request_created":
          await notifyRequestCreated(record, parsed, send);
          return;
        case "refill.approved":
          await notifyApproved(record, parsed, send);
          return;
        case "refill.rejected":
          await notifyRejected(record, parsed, send);
          return;
        case "refill.sent_to_pharmacy":
          await notifySentToPharmacy(record, parsed, send, sendTopic);
          return;
      }
    },
  };
}

/** Optional SMS when patient enabled refill SMS channel and has a phone on file. */
async function maybeSendRefillReminderSms(
  patientUserId: string,
  body: string,
): Promise<void> {
  try {
    const { preferences } = await patientRefillReminderPreferencesService
      .getWithRows(patientUserId);
    if (!preferences.refillRemindersEnabled || !preferences.channels.sms) {
      return;
    }
    const { rows } = await postgresService.query(
      "SELECT phone FROM auth.users WHERE id = $1::uuid",
      [patientUserId],
    );
    const phone = rows[0]?.phone;
    if (typeof phone !== "string" || !phone.trim()) return;
    await smsService.sendTransactional(phone.trim(), body);
  } catch (err) {
    console.warn(
      "[refillNotificationHandler] refill reminder SMS skipped:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

// ---------------------------------------------------------------------------
// Per-event-type dispatchers
// ---------------------------------------------------------------------------

async function notifyReminderDue(
  record: OutboxRecord,
  parsed: RefillPayload,
  send: typeof sendNotification,
): Promise<void> {
  // Choice B: both patient and prescriber notified from this single
  // event. The notification handler is the ONLY thing that fans out;
  // the outbox carries one event per refill_request creation.
  if (!parsed.patientId) {
    throw new Error(
      `[refillNotificationHandler] missing patientId on ${record.eventType} (record ${record.id})`,
    );
  }
  if (!parsed.prescriberUserId) {
    throw new Error(
      `[refillNotificationHandler] missing prescriberUserId on ${record.eventType} (record ${record.id})`,
    );
  }

  const sweepOnly = parsed.reminderSweep === true;
  const patientCopy = sweepOnly
    ? parsed.manualReviewRequired
      ? {
        title: "Refill reminder",
        body:
          "Your medication may need a refill soon. This refill may require review by your doctor. Review your refill plan and request a refill if needed.",
      }
      : {
        title: "Refill reminder",
        body:
          "Your medication may need a refill soon. Review your refill plan and request a refill if needed.",
      }
    : {
      title: "Refill reminder",
      body:
        "Your medication is running low. We've drafted a refill request for your prescriber to approve.",
    };
  const patientDataExtras = sweepOnly && parsed.recurringPlanId
    ? {
      screenPath: `/adherence/${parsed.recurringPlanId}`,
      manualReviewRequired: parsed.manualReviewRequired === true,
    }
    : {};
  const prescriberCopy = sweepOnly
    ? {
      title: "Refill may be needed soon",
      body:
        "A patient on a recurring prescription is approaching the estimated depletion window. Review when appropriate.",
    }
    : {
      title: "Refill needed for your patient",
      body:
        "A patient on a recurring prescription is approaching depletion. A refill request is awaiting your decision.",
    };

  await send(parsed.patientId, {
    category: "refill",
    title: patientCopy.title,
    body: patientCopy.body,
    priority: "default",
    data: baseData(
      record,
      parsed,
      "patient",
      "refill.reminder_due",
      patientDataExtras,
    ),
  });
  await maybeSendRefillReminderSms(parsed.patientId, patientCopy.body);
  await send(parsed.prescriberUserId, {
    category: "refill",
    title: prescriberCopy.title,
    body: prescriberCopy.body,
    priority: "high",
    data: baseData(record, parsed, "prescriber", "refill.reminder_due"),
  });
}

async function notifyRequestCreated(
  record: OutboxRecord,
  parsed: RefillPayload,
  send: typeof sendNotification,
): Promise<void> {
  if (!parsed.patientId) {
    throw new Error(
      `[refillNotificationHandler] missing patientId on ${record.eventType} (record ${record.id})`,
    );
  }
  if (!parsed.prescriberUserId) {
    throw new Error(
      `[refillNotificationHandler] missing prescriberUserId on ${record.eventType} (record ${record.id})`,
    );
  }

  const patientCopy = {
    title: "Refill request submitted",
    body:
      "Your refill request was submitted. We'll let you know once your prescriber has reviewed it.",
  };
  const prescriberCopy = {
    title: "Refill request awaiting your approval",
    body:
      "A patient has submitted a refill request. Tap to review and approve or reject.",
  };

  await send(parsed.patientId, {
    category: "refill",
    title: patientCopy.title,
    body: patientCopy.body,
    priority: "default",
    data: baseData(record, parsed, "patient", "refill.request_created"),
  });
  await send(parsed.prescriberUserId, {
    category: "refill",
    title: prescriberCopy.title,
    body: prescriberCopy.body,
    priority: "high",
    data: baseData(record, parsed, "prescriber", "refill.request_created"),
  });
}

async function notifyApproved(
  record: OutboxRecord,
  parsed: RefillPayload,
  send: typeof sendNotification,
): Promise<void> {
  if (!parsed.patientId) {
    throw new Error(
      `[refillNotificationHandler] missing patientId on ${record.eventType} (record ${record.id})`,
    );
  }
  await send(parsed.patientId, {
    category: "refill",
    title: "Refill approved",
    body:
      "Your prescriber has approved your refill. Your pharmacy will prepare your order shortly.",
    priority: "high",
    data: baseData(record, parsed, "patient", "refill.approved"),
  });
}

async function notifyRejected(
  record: OutboxRecord,
  parsed: RefillPayload,
  send: typeof sendNotification,
): Promise<void> {
  if (!parsed.patientId) {
    throw new Error(
      `[refillNotificationHandler] missing patientId on ${record.eventType} (record ${record.id})`,
    );
  }
  await send(parsed.patientId, {
    category: "refill",
    title: "Refill not approved",
    body:
      "Your refill request was not approved. Please contact your prescriber for next steps.",
    priority: "high",
    data: baseData(record, parsed, "patient", "refill.rejected"),
  });
}

async function notifySentToPharmacy(
  record: OutboxRecord,
  parsed: RefillPayload,
  send: typeof sendNotification,
  sendTopic: typeof sendToTopic,
): Promise<void> {
  if (!parsed.patientId) {
    throw new Error(
      `[refillNotificationHandler] missing patientId on ${record.eventType} (record ${record.id})`,
    );
  }
  if (!parsed.pharmacyTenantId) {
    throw new Error(
      `[refillNotificationHandler] missing pharmacyTenantId on ${record.eventType} (record ${record.id})`,
    );
  }

  await send(parsed.patientId, {
    category: "refill",
    title: "Refill sent to your pharmacy",
    body:
      "Your refill is now with the pharmacy. They will prepare your order and you'll be notified to pay.",
    priority: "high",
    data: baseData(record, parsed, "patient", "refill.sent_to_pharmacy"),
  });

  // Pharmacy fan-out via topic — matches the existing
  // `pharmacy_id_<tenantId>` auto-subscription pattern. The topic
  // payload carries `category` so the Node worker can apply
  // per-recipient preference + quiet-hours gating downstream.
  await sendTopic(`pharmacy_id_${parsed.pharmacyTenantId}`, {
    category: "refill",
    title: "New refill in your inbox",
    body:
      "A refill request has been routed to your pharmacy. Open the inbox to prepare it.",
    priority: "high",
    data: baseData(record, parsed, "pharmacy", "refill.sent_to_pharmacy"),
  });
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

function requireString(
  v: unknown,
  field: string,
  record: OutboxRecord,
): string {
  const s = stringField(v);
  if (!s) {
    throw new Error(
      `[refillNotificationHandler] missing ${field} on ${record.eventType} (record ${record.id})`,
    );
  }
  return s;
}
