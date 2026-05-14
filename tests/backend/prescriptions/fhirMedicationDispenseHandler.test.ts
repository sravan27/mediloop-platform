/**
 * Phase 2 PR 6b — tests for the FHIR MedicationDispense STUB.
 *
 * The handler is deliberately a no-op (see file header comment in
 * fhirMedicationDispenseHandler.ts). These tests pin that contract
 * so a future "real" implementation must explicitly delete or
 * rewrite them, surfacing the cutover in code review:
 *
 *   - supports() matches order.paid only (not order.payment_failed)
 *   - handle() resolves successfully (NEVER throws)
 *   - handle() invokes the injected log sink exactly once, with the
 *     identifiers a real implementation will need
 */

import {
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createFhirMedicationDispenseHandler } from "../../../backend/modules/prescriptions/eventHandlers/fhirMedicationDispenseHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function fakeRecord(overrides: Partial<OutboxRecord> = {}): OutboxRecord {
  return {
    id: "outbox-1",
    eventType: "order.paid",
    aggregateType: "pharmacy_order",
    aggregateId: "order-1",
    tenantId: "tenant-1",
    payload: {
      orderId: "order-1",
      paymentRecordId: "rec-1",
    },
    metadata: {},
    correlationId: null,
    status: "pending",
    attemptCount: 0,
    nextAttemptAt: null,
    lastError: null,
    createdAt: "2026-05-14T00:00:00.000Z",
    updatedAt: "2026-05-14T00:00:00.000Z",
    publishedAt: null,
    ...overrides,
  } as OutboxRecord;
}

Deno.test({
  ...testOpts,
  name: "supports() matches order.paid",
  fn() {
    const handler = createFhirMedicationDispenseHandler();
    assertStrictEquals(handler.supports(fakeRecord({ eventType: "order.paid" })), true);
  },
});

Deno.test({
  ...testOpts,
  name: "supports() does NOT match order.payment_failed (failed payment never produces a dispense)",
  fn() {
    const handler = createFhirMedicationDispenseHandler();
    assertStrictEquals(
      handler.supports(fakeRecord({ eventType: "order.payment_failed" })),
      false,
    );
  },
});

Deno.test({
  ...testOpts,
  name: "supports() does NOT match unrelated events",
  fn() {
    const handler = createFhirMedicationDispenseHandler();
    assertStrictEquals(
      handler.supports(fakeRecord({ eventType: "prescription.signed" })),
      false,
    );
    assertStrictEquals(
      handler.supports(fakeRecord({ eventType: "order.payment_requested" })),
      false,
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle() resolves with no side effect except the log sink (no-op contract)",
  async fn() {
    const calls: Array<Record<string, unknown>> = [];
    const handler = createFhirMedicationDispenseHandler({
      log: (entry) => calls.push(entry),
    });
    await handler.handle(fakeRecord());
    assertStrictEquals(calls.length, 1);
    assertEquals(calls[0], {
      orderId: "order-1",
      paymentRecordId: "rec-1",
      outboxEventId: "outbox-1",
      correlationId: null,
    });
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle() never throws even when payload is missing identifiers (publisher would otherwise spin on this stub)",
  async fn() {
    const handler = createFhirMedicationDispenseHandler({ log: () => {} });
    // No throw expected.
    await handler.handle(fakeRecord({ payload: {} }));
    await handler.handle(fakeRecord({ payload: null as unknown as Record<string, unknown> }));
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle() forwards correlationId when present (a future real handler will need it for FHIR resource metadata)",
  async fn() {
    const calls: Array<Record<string, unknown>> = [];
    const handler = createFhirMedicationDispenseHandler({
      log: (entry) => calls.push(entry),
    });
    await handler.handle(
      fakeRecord({ correlationId: "corr-abc-123" }),
    );
    assertStrictEquals(calls[0].correlationId, "corr-abc-123");
  },
});
