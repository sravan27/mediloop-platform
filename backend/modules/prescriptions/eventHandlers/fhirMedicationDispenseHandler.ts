/**
 * Phase 2 PR 6b — FHIR `MedicationDispense` mirror STUB.
 *
 * The full MedicationDispense mirror is deliberately deferred to a
 * follow-up PR per the user's choice in PR 6b's design discussion
 * ("keep PR B focused on webhook correctness, payment lifecycle,
 * stock finalization, and idempotency"). This file exists so:
 *
 *   1. The outbox runtime already registers a handler for
 *      `order.paid` from day one. Operators can grep for the
 *      handler name and confirm "yes, the system intends to mirror
 *      to FHIR; the real implementation is on the roadmap".
 *
 *   2. The future MedicationDispense PR has an obvious landing site:
 *      replace the `handle()` body, drop the `[stub]` log line,
 *      flip the no-op test to a positive test. The wiring in
 *      prescriptionOutboxRuntime stays untouched.
 *
 * Behaviour today
 * ---------------
 *   - `supports(record)` matches `order.paid`. We do NOT match
 *     `order.payment_failed` — a failed payment never produces a
 *     MedicationDispense.
 *   - `handle(record)` logs a single line at info level and
 *     returns. NEVER throws — the outbox publisher would treat a
 *     throw as a retryable failure and we don't want to spin on
 *     "stub-not-implemented" forever.
 *
 * Once the real handler lands it should:
 *   - construct a FHIR R4 `MedicationDispense` resource
 *     (status=completed, subject=Patient, performer=Organization
 *     of the pharmacy, authorizingPrescription=MedicationRequest,
 *     quantity, whenHandedOver=order.paidAt)
 *   - POST/PUT it to the configured FHIR endpoint (re-using the
 *     same fhirCreateUpdateClient pattern as the MedicationRequest
 *     mirror)
 *   - persist a fhir_resource_links row mapping the local order
 *     id to the FHIR MedicationDispense id, so refunds /
 *     corrections can find the resource
 *   - keep the same idempotency story (outbox at-least-once +
 *     fhir_resource_links uniqueness)
 */

import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "order.paid",
]);

export interface FhirMedicationDispenseHandlerOptions {
  /**
   * Override the "stub fired" sink (used by tests to capture
   * invocations without console noise). Defaults to a single
   * structured `[fhirMedicationDispenseHandler][stub]` info log.
   */
  log?: (entry: {
    orderId: string | null;
    paymentRecordId: string | null;
    outboxEventId: string;
    correlationId: string | null;
  }) => void;
}

export function createFhirMedicationDispenseHandler(
  options: FhirMedicationDispenseHandlerOptions = {},
): OutboxEventHandler {
  const log = options.log ?? defaultLog;

  return {
    name: "fhir-medication-dispense-stub",
    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },
    handle(record: OutboxRecord): Promise<void> {
      const payload = record.payload ?? {};
      log({
        orderId: stringField(payload.orderId) ?? null,
        paymentRecordId: stringField(payload.paymentRecordId) ?? null,
        outboxEventId: record.id,
        correlationId: record.correlationId ?? null,
      });
      // Intentional no-op. Real implementation lands in the
      // dedicated MedicationDispense PR. We DO NOT throw — see
      // file header for rationale.
      return Promise.resolve();
    },
  };
}

function defaultLog(entry: {
  orderId: string | null;
  paymentRecordId: string | null;
  outboxEventId: string;
  correlationId: string | null;
}): void {
  console.info(
    "[fhirMedicationDispenseHandler][stub] order.paid received; mirror deferred to follow-up PR",
    JSON.stringify(entry),
  );
}

function stringField(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}
