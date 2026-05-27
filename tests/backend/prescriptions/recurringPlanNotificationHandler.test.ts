/**
 * Phase 2 PR 10 — recurringPlanNotificationHandler tests.
 *
 * Subscribes to all 5 recurring_plan.* lifecycle events and notifies
 * the patient. The prescriber is the actor; they don't get a push.
 *
 * Coverage:
 *   - supports() returns true only for the 5 plan events.
 *   - happy path for each lifecycle event: title + body + data bag.
 *   - missing patientId throws (publisher retries).
 *   - missing recurringPlanId throws.
 *   - NO medical details leak in title/body/data (medicationName,
 *     dose, frequency, prescribedQuantity, instructions).
 *   - duplicate outbox delivery: invoking handle(record) twice with
 *     the same record produces two identical queue calls (handler is
 *     stateless; the worker dedupes via outboxEventId).
 *   - reason in payload appears in data bag but NEVER in body copy.
 */

import {
  assert,
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createRecurringPlanNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/recurringPlanNotificationHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PATIENT_ID = "77777777-7777-4777-8777-777777777777";
const PLAN_ID = "11111111-1111-4111-8111-111111111111";
const RX_ID = "22222222-2222-4222-8222-222222222222";
const OUTBOX_ID = "55555555-5555-4555-8555-555555555555";
const TENANT_ID = "33333333-3333-4333-8333-333333333333";

interface SendCall {
  userId: string;
  payload: {
    title: string;
    body: string;
    priority?: string;
    data?: Record<string, unknown>;
  };
}
function makeSend(): {
  send: (
    userId: string,
    payload: SendCall["payload"],
  ) => Promise<{ success: boolean }>;
  calls: SendCall[];
} {
  const calls: SendCall[] = [];
  const send = (userId: string, payload: SendCall["payload"]) => {
    calls.push({ userId, payload });
    return Promise.resolve({ success: true });
  };
  return {
    send: send as unknown as (
      userId: string,
      payload: SendCall["payload"],
    ) => Promise<{ success: boolean }>,
    calls,
  };
}

function makeRecord(
  overrides: Partial<OutboxRecord> = {},
): OutboxRecord {
  return {
    id: OUTBOX_ID,
    eventType: "recurring_plan.created",
    aggregateType: "recurring_plan",
    aggregateId: PLAN_ID,
    tenantId: TENANT_ID,
    payload: {
      recurringPlanId: PLAN_ID,
      prescriptionId: RX_ID,
      patientId: PATIENT_ID,
      newStatus: "active",
      previousStatuses: [],
      reason: null,
      actedByMembershipId: "membership-1",
      actedByUserId: "prescriber-1",
    },
    metadata: {},
    correlationId: "corr-abc",
    status: "pending",
    retryCount: 0,
    nextAttemptAt: "2026-05-14T00:00:00.000Z",
    lastError: null,
    createdAt: "2026-05-14T00:00:00.000Z",
    publishedAt: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// supports()
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "supports() — true only for the 5 recurring_plan.* events",
  fn() {
    const { send } = makeSend();
    const handler = createRecurringPlanNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    for (
      const t of [
        "recurring_plan.created",
        "recurring_plan.paused",
        "recurring_plan.resumed",
        "recurring_plan.ended",
        "recurring_plan.cancelled",
      ]
    ) {
      assertStrictEquals(
        handler.supports(
          makeRecord({ eventType: t as OutboxRecord["eventType"] }),
        ),
        true,
        `should support ${t}`,
      );
    }
    for (
      const t of [
        "refill.reminder_due",
        "refill.request_created",
        "refill.approved",
        "refill.rejected",
        "refill.sent_to_pharmacy",
        "order.payment_requested",
      ]
    ) {
      assertStrictEquals(
        handler.supports(
          makeRecord({ eventType: t as OutboxRecord["eventType"] }),
        ),
        false,
        `should NOT support ${t}`,
      );
    }
  },
});

// ---------------------------------------------------------------------------
// Per-event happy paths
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() recurring_plan.created — patient push with activation copy + safe data bag",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createRecurringPlanNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await handler.handle(makeRecord({ eventType: "recurring_plan.created" }));
    assertStrictEquals(calls.length, 1);
    assertStrictEquals(calls[0].userId, PATIENT_ID);
    assertEquals(calls[0].payload.title, "Repeat prescription activated");
    assert(calls[0].payload.body.includes("repeat prescription is now active"));
    const data = calls[0].payload.data as Record<string, unknown>;
    assertStrictEquals(data.kind, "recurring_plan.created");
    assertStrictEquals(data.recipient, "patient");
    assertStrictEquals(data.recurringPlanId, PLAN_ID);
    assertStrictEquals(data.prescriptionId, RX_ID);
    assertStrictEquals(data.newStatus, "active");
    assertStrictEquals(data.outboxEventId, OUTBOX_ID);
    assertStrictEquals(data.correlationId, "corr-abc");
  },
});

Deno.test({
  ...testOpts,
  name: "handle() recurring_plan.paused — patient push with paused copy",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createRecurringPlanNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await handler.handle(makeRecord({
      eventType: "recurring_plan.paused",
      payload: {
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        newStatus: "paused",
        reason: null,
      },
    }));
    assertEquals(calls[0].payload.title, "Repeat prescription paused");
    assert(calls[0].payload.body.includes("paused by your prescriber"));
    assertStrictEquals(
      (calls[0].payload.data as Record<string, unknown>).newStatus,
      "paused",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "handle() recurring_plan.resumed — patient push with resumed copy",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createRecurringPlanNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await handler.handle(makeRecord({
      eventType: "recurring_plan.resumed",
      payload: {
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        newStatus: "active",
      },
    }));
    assertEquals(calls[0].payload.title, "Repeat prescription resumed");
    assert(calls[0].payload.body.includes("resumed"));
  },
});

Deno.test({
  ...testOpts,
  name: "handle() recurring_plan.ended — patient push with ended copy",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createRecurringPlanNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await handler.handle(makeRecord({
      eventType: "recurring_plan.ended",
      payload: {
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        newStatus: "ended",
        reason: "refills_cap_reached",
      },
    }));
    assertEquals(calls[0].payload.title, "Repeat prescription ended");
    // body says "Tap to see details" when reason present, NOT the reason itself.
    assert(calls[0].payload.body.includes("Tap to see details"));
    assert(!calls[0].payload.body.includes("refills_cap_reached"));
    assertStrictEquals(
      (calls[0].payload.data as Record<string, unknown>).reason,
      "refills_cap_reached",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "handle() recurring_plan.cancelled — patient push with cancellation copy",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createRecurringPlanNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await handler.handle(makeRecord({
      eventType: "recurring_plan.cancelled",
      payload: {
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        newStatus: "cancelled",
        reason: null,
      },
    }));
    assertEquals(calls[0].payload.title, "Repeat prescription cancelled");
    assert(calls[0].payload.body.includes("cancelled by your prescriber"));
  },
});

// ---------------------------------------------------------------------------
// Failure modes
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "handle() — missing patientId throws (publisher will retry)",
  async fn() {
    const { send } = makeSend();
    const handler = createRecurringPlanNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await assertRejects(
      () =>
        handler.handle(makeRecord({
          payload: { recurringPlanId: PLAN_ID, prescriptionId: RX_ID },
        })),
      Error,
      "missing patientId",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "handle() — missing recurringPlanId throws",
  async fn() {
    const { send } = makeSend();
    const handler = createRecurringPlanNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    await assertRejects(
      () =>
        handler.handle(makeRecord({
          payload: { patientId: PATIENT_ID, prescriptionId: RX_ID },
        })),
      Error,
      "missing recurringPlanId",
    );
  },
});

// ---------------------------------------------------------------------------
// Sensitive-data leak guards
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() — title/body/data must NOT contain medical details even if present in the outbox payload",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createRecurringPlanNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    // A malicious / accidentally-rich outbox payload: medication
    // name, dose, frequency, instructions, prescribedQuantity. None
    // of these should appear in the title/body/data bag.
    await handler.handle(makeRecord({
      eventType: "recurring_plan.created",
      payload: {
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        newStatus: "active",
        medicationName: "Amoxicillin 500mg",
        medicationCode: "CIS-1234567",
        dose: "1 capsule",
        frequency: "twice daily",
        prescribedQuantity: 60,
        instructions: "Take with food",
        animalId: "animal-xyz",
        prescriberUserId: "prescriber-1",
        actorIpAddress: "203.0.113.5",
      },
    }));
    const body = calls[0].payload.body;
    const title = calls[0].payload.title;
    const data = JSON.stringify(calls[0].payload.data ?? {});

    for (
      const banned of [
        "Amoxicillin",
        "500mg",
        "CIS-1234567",
        "twice daily",
        "Take with food",
        "1 capsule",
        "203.0.113.5",
      ]
    ) {
      assert(!body.includes(banned), `body leaked "${banned}"`);
      assert(!title.includes(banned), `title leaked "${banned}"`);
      assert(!data.includes(banned), `data leaked "${banned}"`);
    }

    // Whitelisted data fields are exactly:
    const dataObj = calls[0].payload.data as Record<string, unknown>;
    const allowedKeys = new Set([
      "kind",
      "eventType",
      "recipient",
      "recurringPlanId",
      "prescriptionId",
      "newStatus",
      "reason",
      "outboxEventId",
      "correlationId",
    ]);
    for (const k of Object.keys(dataObj)) {
      assert(
        allowedKeys.has(k),
        `unexpected data field "${k}" — handler must not forward arbitrary payload keys`,
      );
    }
  },
});

// ---------------------------------------------------------------------------
// Duplicate delivery / idempotency
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() — duplicate outbox delivery: same record handled twice produces identical queue calls (worker dedupes via outboxEventId)",
  async fn() {
    const { send, calls } = makeSend();
    const handler = createRecurringPlanNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
    });
    const record = makeRecord();
    await handler.handle(record);
    await handler.handle(record);

    assertStrictEquals(calls.length, 2);
    assertStrictEquals(calls[0].userId, calls[1].userId);
    assertStrictEquals(calls[0].payload.title, calls[1].payload.title);
    assertStrictEquals(calls[0].payload.body, calls[1].payload.body);
    // outboxEventId is identical so the worker can dedupe.
    const data0 = calls[0].payload.data as Record<string, unknown>;
    const data1 = calls[1].payload.data as Record<string, unknown>;
    assertStrictEquals(data0.outboxEventId, data1.outboxEventId);
    assertStrictEquals(data0.outboxEventId, OUTBOX_ID);
  },
});
