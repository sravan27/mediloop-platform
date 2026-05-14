/**
 * Phase 2 PR 10 — outbox handler that turns recurring-plan lifecycle
 * events into queued patient notifications.
 *
 * Subscribes to:
 *   - recurring_plan.created
 *   - recurring_plan.paused
 *   - recurring_plan.resumed
 *   - recurring_plan.ended
 *   - recurring_plan.cancelled
 *
 * Audience (Choice 3.A): the patient. The prescriber is the actor on
 * every lifecycle transition; they don't need a push for an action
 * they just took. Doctor/vet visibility for these events is provided
 * by the audit log + the prescriber UI.
 *
 * Body & data policy
 * ------------------
 *   - No medical details (medication name, dose, frequency,
 *     instructions, prescribed quantity, etc.).
 *   - Only safe references in the data bag: `recurringPlanId`,
 *     `prescriptionId`, plus the lifecycle status enum. Anything
 *     prescriber-side (`actedByUserId`, `actedByMembershipId`) is
 *     dropped — those are audit-only.
 *   - Body copy is generic ("Your repeat prescription has been
 *     paused by your prescriber") so the push surface never carries
 *     identifying clinical context.
 *
 * Idempotency
 * -----------
 *   The outbox publisher is at-least-once. The handler is stateless
 *   and includes `outboxEventId` in the data bag so the notification
 *   worker can dedupe persistent rows on `dedupe_key` (matches the
 *   existing payment-requested handler pattern).
 *
 * Failure
 * -------
 *   Missing `patientId` throws — that's a publisher bug, not
 *   transient. Anything else (queue unavailable, etc.) bubbles so
 *   the publisher retries with backoff.
 */

import { sendNotification } from "../../notifications/services/notificationService.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "recurring_plan.created",
  "recurring_plan.paused",
  "recurring_plan.resumed",
  "recurring_plan.ended",
  "recurring_plan.cancelled",
]);

export interface RecurringPlanNotificationHandlerOptions {
  /** Override the actual notification dispatch (used by tests). */
  send?: typeof sendNotification;
}

interface Copy {
  title: string;
  body: string;
  /** Stable client-side discriminator for in-app navigation. */
  kind: string;
}

function copyFor(eventType: string, hasReason: boolean): Copy {
  switch (eventType) {
    case "recurring_plan.created":
      return {
        kind: "recurring_plan.created",
        title: "Repeat prescription activated",
        body:
          "Your repeat prescription is now active. We'll remind you before each refill is due.",
      };
    case "recurring_plan.paused":
      return {
        kind: "recurring_plan.paused",
        title: "Repeat prescription paused",
        body: hasReason
          ? "Your repeat prescription has been paused by your prescriber. Tap to see details."
          : "Your repeat prescription has been paused by your prescriber.",
      };
    case "recurring_plan.resumed":
      return {
        kind: "recurring_plan.resumed",
        title: "Repeat prescription resumed",
        body:
          "Your repeat prescription has been resumed. Refill reminders will continue as scheduled.",
      };
    case "recurring_plan.ended":
      return {
        kind: "recurring_plan.ended",
        title: "Repeat prescription ended",
        body: hasReason
          ? "Your repeat prescription has ended. Tap to see details."
          : "Your repeat prescription has ended.",
      };
    case "recurring_plan.cancelled":
      return {
        kind: "recurring_plan.cancelled",
        title: "Repeat prescription cancelled",
        body: hasReason
          ? "Your repeat prescription was cancelled. Tap to see details."
          : "Your repeat prescription was cancelled by your prescriber.",
      };
    default:
      // Should never reach here — `supports()` gates by event type.
      return {
        kind: "recurring_plan.unknown",
        title: "Repeat prescription update",
        body: "There is an update to your repeat prescription.",
      };
  }
}

export function createRecurringPlanNotificationHandler(
  options: RecurringPlanNotificationHandlerOptions = {},
): OutboxEventHandler {
  const send = options.send ?? sendNotification;

  return {
    name: "recurring-plan-notification",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    async handle(record: OutboxRecord): Promise<void> {
      const payload = record.payload ?? {};

      const patientId = stringField(payload.patientId);
      const recurringPlanId = stringField(payload.recurringPlanId);

      if (!patientId) {
        throw new Error(
          `[recurringPlanNotificationHandler] missing patientId on ${record.eventType} (record ${record.id})`,
        );
      }
      if (!recurringPlanId) {
        throw new Error(
          `[recurringPlanNotificationHandler] missing recurringPlanId on ${record.eventType} (record ${record.id})`,
        );
      }

      const reason = stringField(payload.reason);
      const copy = copyFor(record.eventType, reason != null);

      await send(patientId, {
        category: "recurring_plan",
        title: copy.title,
        body: copy.body,
        priority: "default",
        data: {
          kind: copy.kind,
          eventType: record.eventType,
          recipient: "patient",
          recurringPlanId,
          prescriptionId: stringField(payload.prescriptionId) ?? null,
          newStatus: stringField(payload.newStatus) ?? null,
          // `reason` is included in the in-app data bag so the UI can
          // render it on a detail screen. It is NOT placed in `body`
          // because reasons may carry clinical context and the push
          // surface must stay medical-detail-free.
          reason: reason ?? null,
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
