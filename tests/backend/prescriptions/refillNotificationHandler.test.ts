/**
 * Phase 2 PR 10 — refillNotificationHandler tests.
 *
 * Subscribes to:
 *   - refill.reminder_due          → patient + prescriber
 *   - refill.request_created       → patient + prescriber
 *   - refill.approved              → patient
 *   - refill.rejected              → patient
 *   - refill.sent_to_pharmacy      → patient + pharmacy (topic)
 *
 * Coverage:
 *   - supports() returns true only for the 5 refill.* events.
 *   - Happy path for each event: correct recipients, titles, body
 *     copy, priority, and data bag content.
 *   - Pharmacy topic broadcast for refill.sent_to_pharmacy uses the
 *     `pharmacy_id_<tenantId>` topic.
 *   - Missing required IDs throw: patientId, refillRequestId,
 *     prescriberUserId (for prescriber-targeted events), and
 *     pharmacyTenantId (for sent_to_pharmacy).
 *   - No medical-detail leakage in title/body/data even when the
 *     outbox payload accidentally carries medication-shaped fields.
 *   - Duplicate outbox delivery: handle(record) twice produces
 *     deterministic identical queue calls keyed by outboxEventId.
 *   - Doctor rejection `reason` flows into the in-app data bag but
 *     NEVER into the push body.
 */

import {
  assert,
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createRefillNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/refillNotificationHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PATIENT_ID = "77777777-7777-4777-8777-777777777777";
const PRESCRIBER_ID = "88888888-8888-4888-8888-888888888888";
const PLAN_ID = "11111111-1111-4111-8111-111111111111";
const RX_ID = "22222222-2222-4222-8222-222222222222";
const REQUEST_ID = "44444444-4444-4444-8444-444444444444";
const PHARMACY_TENANT_ID = "33333333-3333-4333-8333-333333333333";
const PROFESSIONAL_TENANT_ID = "99999999-9999-4999-8999-999999999999";
const INBOX_ITEM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OUTBOX_ID = "55555555-5555-4555-8555-555555555555";

interface UserCall {
  userId: string;
  payload: {
    title: string;
    body: string;
    priority?: string;
    data?: Record<string, unknown>;
  };
}

interface TopicCall {
  topic: string;
  payload: UserCall["payload"];
}

function makeSenders(): {
  send: (
    userId: string,
    payload: UserCall["payload"],
  ) => Promise<{ success: boolean }>;
  sendToTopic: (
    topic: string,
    payload: TopicCall["payload"],
  ) => Promise<{ success: boolean }>;
  userCalls: UserCall[];
  topicCalls: TopicCall[];
} {
  const userCalls: UserCall[] = [];
  const topicCalls: TopicCall[] = [];
  const send = (userId: string, payload: UserCall["payload"]) => {
    userCalls.push({ userId, payload });
    return Promise.resolve({ success: true });
  };
  const sendToTopic = (topic: string, payload: TopicCall["payload"]) => {
    topicCalls.push({ topic, payload });
    return Promise.resolve({ success: true });
  };
  return {
    send: send as unknown as (
      userId: string,
      payload: UserCall["payload"],
    ) => Promise<{ success: boolean }>,
    sendToTopic: sendToTopic as unknown as (
      topic: string,
      payload: TopicCall["payload"],
    ) => Promise<{ success: boolean }>,
    userCalls,
    topicCalls,
  };
}

function makeRecord(
  overrides: Partial<OutboxRecord> = {},
): OutboxRecord {
  return {
    id: OUTBOX_ID,
    eventType: "refill.reminder_due",
    aggregateType: "refill_request",
    aggregateId: REQUEST_ID,
    tenantId: PROFESSIONAL_TENANT_ID,
    payload: {
      refillRequestId: REQUEST_ID,
      recurringPlanId: PLAN_ID,
      prescriptionId: RX_ID,
      prescriptionItemId: "item-1",
      patientId: PATIENT_ID,
      prescriberUserId: PRESCRIBER_ID,
      prescriberType: "doctor",
      professionalTenantId: PROFESSIONAL_TENANT_ID,
      pharmacyTenantId: null,
      animalId: null,
      cycleType: "days_supply",
      triggeredBy: "system",
      planRefillsRemaining: 4,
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

const ALLOWED_DATA_KEYS = new Set([
  "kind",
  "eventType",
  "recipient",
  "refillRequestId",
  "recurringPlanId",
  "prescriptionId",
  "pharmacyTenantId",
  "prescriberType",
  "cycleType",
  "triggeredBy",
  "planRefillsRemaining",
  "rejectionReason",
  "outboxEventId",
  "correlationId",
  "screenPath",
  "manualReviewRequired",
]);

function assertNoMedicalLeak(
  title: string,
  body: string,
  data: Record<string, unknown>,
): void {
  const dataStr = JSON.stringify(data);
  for (
    const banned of [
      "Amoxicillin",
      "500mg",
      "CIS-1234567",
      "twice daily",
      "Take with food",
      "1 capsule",
      "203.0.113.5",
      // membershipId / actor ids must not be in the data bag either.
      "doctorUserId",
      "decidedByMembershipId",
      "actedByUserId",
    ]
  ) {
    assert(!title.includes(banned), `title leaked "${banned}"`);
    assert(!body.includes(banned), `body leaked "${banned}"`);
    assert(!dataStr.includes(banned), `data leaked "${banned}"`);
  }
  for (const k of Object.keys(data)) {
    assert(
      ALLOWED_DATA_KEYS.has(k),
      `unexpected data field "${k}" — handler must not forward arbitrary payload keys`,
    );
  }
}

// ---------------------------------------------------------------------------
// supports()
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "supports() — true only for the 5 refill.* events",
  fn() {
    const { send, sendToTopic } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    for (
      const t of [
        "refill.reminder_due",
        "refill.request_created",
        "refill.approved",
        "refill.rejected",
        "refill.sent_to_pharmacy",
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
        "refill.estimate_calculated",
        "refill.fulfilled",
        "recurring_plan.created",
        "order.payment_requested",
        "pharmacy.order_assembled",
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
// refill.reminder_due — patient + prescriber
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() refill.reminder_due — sends to BOTH patient and prescriber from a single event",
  async fn() {
    const { send, sendToTopic, userCalls, topicCalls } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await handler.handle(makeRecord({ eventType: "refill.reminder_due" }));

    assertStrictEquals(userCalls.length, 2);
    assertStrictEquals(topicCalls.length, 0);

    const patient = userCalls.find((c) => c.userId === PATIENT_ID)!;
    const prescriber = userCalls.find((c) => c.userId === PRESCRIBER_ID)!;
    assert(patient, "patient call missing");
    assert(prescriber, "prescriber call missing");
    assertEquals(patient.payload.title, "Refill reminder");
    assertEquals(prescriber.payload.title, "Refill needed for your patient");
    assertStrictEquals(prescriber.payload.priority, "high");

    const patientData = patient.payload.data as Record<string, unknown>;
    assertStrictEquals(patientData.recipient, "patient");
    assertStrictEquals(patientData.refillRequestId, REQUEST_ID);
    assertStrictEquals(patientData.recurringPlanId, PLAN_ID);
    assertStrictEquals(patientData.prescriptionId, RX_ID);
    assertStrictEquals(patientData.outboxEventId, OUTBOX_ID);

    const prescriberData = prescriber.payload.data as Record<string, unknown>;
    assertStrictEquals(prescriberData.recipient, "prescriber");
    assertStrictEquals(prescriberData.refillRequestId, REQUEST_ID);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle() refill.reminder_due — scheduling sweep (reminderSweep) notifies without refillRequestId",
  async fn() {
    const { send, sendToTopic, userCalls, topicCalls } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await handler.handle(makeRecord({
      eventType: "refill.reminder_due",
      aggregateType: "recurring_plan",
      aggregateId: PLAN_ID,
      payload: {
        reminderSweep: true,
        refillRequestId: null,
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        prescriberUserId: PRESCRIBER_ID,
        prescriberType: "doctor",
        professionalTenantId: PROFESSIONAL_TENANT_ID,
        pharmacyTenantId: null,
        triggeredBy: "system",
        planRefillsRemaining: 4,
      },
    }));

    assertStrictEquals(userCalls.length, 2);
    assertStrictEquals(topicCalls.length, 0);
    const patient = userCalls.find((c) => c.userId === PATIENT_ID)!;
    const prescriber = userCalls.find((c) => c.userId === PRESCRIBER_ID)!;
    assert(!patient.payload.body.includes("drafted a refill request"));
    assert(patient.payload.body.includes("may need a refill soon"));
    assert(patient.payload.body.includes("Review your refill plan"));
    const data = patient.payload.data as Record<string, unknown>;
    assertEquals(data.screenPath, `/adherence/${PLAN_ID}`);
    assert(!prescriber.payload.body.includes("awaiting your decision"));
    assertEquals(patient.payload.data?.refillRequestId, null);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle() refill.reminder_due — missing prescriberUserId throws (publisher will retry)",
  async fn() {
    const { send, sendToTopic } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await assertRejects(
      () =>
        handler.handle(makeRecord({
          eventType: "refill.reminder_due",
          payload: {
            refillRequestId: REQUEST_ID,
            recurringPlanId: PLAN_ID,
            patientId: PATIENT_ID,
            prescriberUserId: null, // missing — handler must throw
          },
        })),
      Error,
      "missing prescriberUserId",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "handle() refill.reminder_due — missing patientId throws",
  async fn() {
    const { send, sendToTopic } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await assertRejects(
      () =>
        handler.handle(makeRecord({
          eventType: "refill.reminder_due",
          payload: {
            refillRequestId: REQUEST_ID,
            recurringPlanId: PLAN_ID,
            prescriberUserId: PRESCRIBER_ID,
          },
        })),
      Error,
      "missing patientId",
    );
  },
});

// ---------------------------------------------------------------------------
// refill.request_created — patient + prescriber
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() refill.request_created — patient confirmation + prescriber action-needed",
  async fn() {
    const { send, sendToTopic, userCalls } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await handler.handle(makeRecord({
      eventType: "refill.request_created",
      payload: {
        refillRequestId: REQUEST_ID,
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        prescriberUserId: PRESCRIBER_ID,
        prescriberType: "doctor",
        professionalTenantId: PROFESSIONAL_TENANT_ID,
        triggeredBy: "patient",
        pharmacyTenantId: null,
        cycleType: "days_supply",
      },
    }));

    assertStrictEquals(userCalls.length, 2);
    const patient = userCalls.find((c) => c.userId === PATIENT_ID)!;
    const prescriber = userCalls.find((c) => c.userId === PRESCRIBER_ID)!;
    assertEquals(patient.payload.title, "Refill request submitted");
    assertEquals(
      prescriber.payload.title,
      "Refill request awaiting your approval",
    );
    assertStrictEquals(
      (prescriber.payload.data as Record<string, unknown>).triggeredBy,
      "patient",
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle() refill.request_created — missing prescriberUserId throws (cannot route to doctor)",
  async fn() {
    const { send, sendToTopic } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await assertRejects(
      () =>
        handler.handle(makeRecord({
          eventType: "refill.request_created",
          payload: {
            refillRequestId: REQUEST_ID,
            recurringPlanId: PLAN_ID,
            patientId: PATIENT_ID,
            // prescriberUserId missing
          },
        })),
      Error,
      "missing prescriberUserId",
    );
  },
});

// ---------------------------------------------------------------------------
// refill.approved — patient only
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() refill.approved — patient push only (prescriber is the actor, no push to them)",
  async fn() {
    const { send, sendToTopic, userCalls, topicCalls } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await handler.handle(makeRecord({
      eventType: "refill.approved",
      payload: {
        refillRequestId: REQUEST_ID,
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        // approval payload from RefillApprovalService — includes
        // doctorUserId / decidedByMembershipId. These MUST NOT be in
        // the notification data bag.
        doctorUserId: PRESCRIBER_ID,
        decidedByMembershipId: "membership-1",
        pharmacyTenantId: PHARMACY_TENANT_ID,
        pharmacyInboxItemId: INBOX_ITEM_ID,
      },
    }));

    assertStrictEquals(userCalls.length, 1);
    assertStrictEquals(topicCalls.length, 0);
    assertStrictEquals(userCalls[0].userId, PATIENT_ID);
    assertEquals(userCalls[0].payload.title, "Refill approved");
    const data = userCalls[0].payload.data as Record<string, unknown>;
    assertStrictEquals(data.recipient, "patient");
    assertStrictEquals(data.kind, "refill.approved");
    // doctorUserId / decidedByMembershipId / pharmacyInboxItemId
    // MUST NOT leak. We assert via allowed-key set in the leak guard
    // test, but spot-check here too.
    assertEquals("doctorUserId" in data, false);
    assertEquals("decidedByMembershipId" in data, false);
    assertEquals("pharmacyInboxItemId" in data, false);
  },
});

Deno.test({
  ...testOpts,
  name: "handle() refill.approved — missing patientId throws",
  async fn() {
    const { send, sendToTopic } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await assertRejects(
      () =>
        handler.handle(makeRecord({
          eventType: "refill.approved",
          payload: { refillRequestId: REQUEST_ID },
        })),
      Error,
      "missing patientId",
    );
  },
});

// ---------------------------------------------------------------------------
// refill.rejected — patient only
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() refill.rejected — patient push only; rejection reason flows into data bag but NEVER into body",
  async fn() {
    const { send, sendToTopic, userCalls } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await handler.handle(makeRecord({
      eventType: "refill.rejected",
      payload: {
        refillRequestId: REQUEST_ID,
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        doctorUserId: PRESCRIBER_ID,
        decidedByMembershipId: "membership-1",
        reason: "Recent labs needed before approving refill",
      },
    }));

    assertStrictEquals(userCalls.length, 1);
    assertEquals(userCalls[0].payload.title, "Refill not approved");
    assert(
      !userCalls[0].payload.body.includes("labs"),
      "rejection reason MUST NOT appear in push body",
    );
    const data = userCalls[0].payload.data as Record<string, unknown>;
    assertStrictEquals(
      data.rejectionReason,
      "Recent labs needed before approving refill",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "handle() refill.rejected — no reason supplied: data.rejectionReason is null",
  async fn() {
    const { send, sendToTopic, userCalls } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await handler.handle(makeRecord({
      eventType: "refill.rejected",
      payload: {
        refillRequestId: REQUEST_ID,
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
      },
    }));
    const data = userCalls[0].payload.data as Record<string, unknown>;
    assertStrictEquals(data.rejectionReason, null);
  },
});

// ---------------------------------------------------------------------------
// refill.sent_to_pharmacy — patient + pharmacy topic
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() refill.sent_to_pharmacy — patient direct push + pharmacy topic broadcast (pharmacy_id_<tenantId>)",
  async fn() {
    const { send, sendToTopic, userCalls, topicCalls } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await handler.handle(makeRecord({
      eventType: "refill.sent_to_pharmacy",
      payload: {
        refillRequestId: REQUEST_ID,
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        pharmacyTenantId: PHARMACY_TENANT_ID,
        pharmacyInboxItemId: INBOX_ITEM_ID,
      },
    }));

    assertStrictEquals(userCalls.length, 1);
    assertStrictEquals(topicCalls.length, 1);
    assertStrictEquals(userCalls[0].userId, PATIENT_ID);
    assertEquals(userCalls[0].payload.title, "Refill sent to your pharmacy");
    // Topic naming matches the existing `topicService` auto-subscription pattern.
    assertStrictEquals(
      topicCalls[0].topic,
      `pharmacy_id_${PHARMACY_TENANT_ID}`,
    );
    assertEquals(topicCalls[0].payload.title, "New refill in your inbox");
    const topicData = topicCalls[0].payload.data as Record<string, unknown>;
    assertStrictEquals(topicData.recipient, "pharmacy");
    assertStrictEquals(topicData.pharmacyTenantId, PHARMACY_TENANT_ID);
  },
});

Deno.test({
  ...testOpts,
  name: "handle() refill.sent_to_pharmacy — missing pharmacyTenantId throws",
  async fn() {
    const { send, sendToTopic } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await assertRejects(
      () =>
        handler.handle(makeRecord({
          eventType: "refill.sent_to_pharmacy",
          payload: {
            refillRequestId: REQUEST_ID,
            patientId: PATIENT_ID,
            // pharmacyTenantId missing — required for the topic broadcast
          },
        })),
      Error,
      "missing pharmacyTenantId",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "handle() refill.sent_to_pharmacy — missing patientId throws",
  async fn() {
    const { send, sendToTopic } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    await assertRejects(
      () =>
        handler.handle(makeRecord({
          eventType: "refill.sent_to_pharmacy",
          payload: {
            refillRequestId: REQUEST_ID,
            pharmacyTenantId: PHARMACY_TENANT_ID,
          },
        })),
      Error,
      "missing patientId",
    );
  },
});

// ---------------------------------------------------------------------------
// Missing-actor / wrong-actor guards
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() — missing refillRequestId throws on events that require it (not scheduling sweep)",
  async fn() {
    const { send, sendToTopic } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    for (
      const t of [
        "refill.request_created",
        "refill.approved",
        "refill.rejected",
        "refill.sent_to_pharmacy",
      ]
    ) {
      await assertRejects(
        () =>
          handler.handle(makeRecord({
            eventType: t as OutboxRecord["eventType"],
            payload: {
              // refillRequestId missing
              patientId: PATIENT_ID,
              prescriberUserId: PRESCRIBER_ID,
              pharmacyTenantId: PHARMACY_TENANT_ID,
            },
          })),
        Error,
        "missing refillRequestId",
        `expected throw for ${t}`,
      );
    }
    await assertRejects(
      () =>
        handler.handle(makeRecord({
          eventType: "refill.reminder_due",
          payload: {
            patientId: PATIENT_ID,
            prescriberUserId: PRESCRIBER_ID,
            pharmacyTenantId: PHARMACY_TENANT_ID,
          },
        })),
      Error,
      "missing refillRequestId",
    );
  },
});

// ---------------------------------------------------------------------------
// Sensitive-data leak guards
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() — title/body/data must NOT contain medical details or actor identifiers even if present in the outbox payload",
  async fn() {
    const { send, sendToTopic, userCalls, topicCalls } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    // Accidentally-rich outbox payload with PHI-shaped fields. The
    // handler must whitelist only safe references.
    const richPayload = {
      refillRequestId: REQUEST_ID,
      recurringPlanId: PLAN_ID,
      prescriptionId: RX_ID,
      patientId: PATIENT_ID,
      prescriberUserId: PRESCRIBER_ID,
      prescriberType: "doctor",
      pharmacyTenantId: PHARMACY_TENANT_ID,
      triggeredBy: "system",
      cycleType: "days_supply",
      planRefillsRemaining: 4,
      // ---- not allowed in notification surfaces ----
      medicationName: "Amoxicillin 500mg",
      medicationCode: "CIS-1234567",
      dose: "1 capsule",
      frequency: "twice daily",
      prescribedQuantity: 60,
      instructions: "Take with food",
      doctorUserId: PRESCRIBER_ID,
      decidedByMembershipId: "membership-1",
      pharmacyInboxItemId: INBOX_ITEM_ID,
      actorIpAddress: "203.0.113.5",
      actedByUserId: PRESCRIBER_ID,
    };

    for (
      const t of [
        "refill.reminder_due",
        "refill.request_created",
        "refill.approved",
        "refill.rejected",
        "refill.sent_to_pharmacy",
      ]
    ) {
      userCalls.length = 0;
      topicCalls.length = 0;
      await handler.handle(makeRecord({
        eventType: t as OutboxRecord["eventType"],
        payload: richPayload,
      }));
      for (const call of userCalls) {
        assertNoMedicalLeak(
          call.payload.title,
          call.payload.body,
          (call.payload.data ?? {}) as Record<string, unknown>,
        );
      }
      for (const call of topicCalls) {
        assertNoMedicalLeak(
          call.payload.title,
          call.payload.body,
          (call.payload.data ?? {}) as Record<string, unknown>,
        );
      }
    }
  },
});

// ---------------------------------------------------------------------------
// Duplicate delivery / idempotency
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "handle() — duplicate outbox delivery: same record handled twice produces deterministic identical queue calls (worker dedupes via outboxEventId)",
  async fn() {
    const { send, sendToTopic, userCalls, topicCalls } = makeSenders();
    const handler = createRefillNotificationHandler({
      // deno-lint-ignore no-explicit-any
      send: send as any,
      // deno-lint-ignore no-explicit-any
      sendToTopic: sendToTopic as any,
    });
    const record = makeRecord({
      eventType: "refill.sent_to_pharmacy",
      payload: {
        refillRequestId: REQUEST_ID,
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        pharmacyTenantId: PHARMACY_TENANT_ID,
      },
    });
    await handler.handle(record);
    await handler.handle(record);

    assertStrictEquals(userCalls.length, 2);
    assertStrictEquals(topicCalls.length, 2);
    assertStrictEquals(userCalls[0].userId, userCalls[1].userId);
    assertStrictEquals(userCalls[0].payload.title, userCalls[1].payload.title);
    assertStrictEquals(userCalls[0].payload.body, userCalls[1].payload.body);
    assertStrictEquals(topicCalls[0].topic, topicCalls[1].topic);
    const ud0 = userCalls[0].payload.data as Record<string, unknown>;
    const ud1 = userCalls[1].payload.data as Record<string, unknown>;
    const td0 = topicCalls[0].payload.data as Record<string, unknown>;
    const td1 = topicCalls[1].payload.data as Record<string, unknown>;
    assertStrictEquals(ud0.outboxEventId, OUTBOX_ID);
    assertStrictEquals(ud1.outboxEventId, OUTBOX_ID);
    assertStrictEquals(td0.outboxEventId, OUTBOX_ID);
    assertStrictEquals(td1.outboxEventId, OUTBOX_ID);
  },
});
