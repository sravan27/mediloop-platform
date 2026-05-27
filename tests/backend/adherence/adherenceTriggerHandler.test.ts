/**
 * Adherence PR 12 — AdherenceTriggerHandler tests.
 *
 * Verifies the order → refill_request → plan resolution chain plus
 * the skip conditions defined in the handler module header.
 *
 * Coverage:
 *   - supports() filters to delivery.completed only.
 *   - Happy path: resolves the chain and delegates to the engine.
 *   - Missing orderId in payload → no engine call.
 *   - Order not found → no engine call.
 *   - Order with no refillRequestId (first-cycle dispense) → no engine call.
 *   - Refill not found → no engine call.
 *   - Engine errors bubble (publisher retries).
 */

import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  type AdherenceTriggerHandlerOptions,
  createAdherenceTriggerHandler,
} from "../../../backend/modules/adherence/eventHandlers/adherenceTriggerHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";
import type {
  PharmacyOrder,
  RefillRequest,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const REFILL_ID = "22222222-2222-4222-8222-222222222222";
const PLAN_ID = "33333333-3333-4333-8333-333333333333";
function record(
  payload: Record<string, unknown> = { orderId: ORDER_ID },
  eventType: OutboxRecord["eventType"] = "delivery.completed",
): OutboxRecord {
  return {
    id: "out-1",
    eventType,
    aggregateType: "delivery",
    aggregateId: "delivery-1",
    tenantId: null,
    payload,
    metadata: {},
    correlationId: null,
    status: "publishing",
    retryCount: 0,
    nextAttemptAt: "2026-02-01T00:00:00.000Z",
    lastError: null,
    createdAt: "2026-02-01T00:00:00.000Z",
    publishedAt: null,
  };
}

function fakeOrder(refillRequestId: string | null = REFILL_ID): PharmacyOrder {
  return { id: ORDER_ID, refillRequestId } as unknown as PharmacyOrder;
}

function fakeRefill(planId: string = PLAN_ID): RefillRequest {
  return {
    id: REFILL_ID,
    recurringPlanId: planId,
    prescriptionItemId: "item-1",
    patientId: "patient-1",
    triggeredBy: "system",
    status: "fulfilled",
    pharmacyTenantId: null,
    resultingOrderId: ORDER_ID,
    doctorDecisionUserId: null,
    doctorDecisionAt: null,
    doctorRejectionReason: null,
    createdAt: "2026-01-30T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
  };
}

function buildHandler(opts: {
  order?: PharmacyOrder | null;
  refill?: RefillRequest | null;
  engineCalls?: Array<{ planId: string; outboxId: string }>;
  engineThrows?: boolean;
}) {
  const engineCalls = opts.engineCalls ?? [];
  const engine = {
    buildSnapshotForDelivery: (input: {
      outboxRecord: OutboxRecord;
      recurringPlanId?: string | null;
    }) => {
      if (opts.engineThrows) {
        return Promise.reject(new Error("engine boom"));
      }
      engineCalls.push({
        planId: input.recurringPlanId ?? "",
        outboxId: input.outboxRecord.id,
      });
      return Promise.resolve(null);
    },
    buildSnapshotForSweep: () => Promise.resolve(null),
  } as unknown as NonNullable<AdherenceTriggerHandlerOptions["engine"]>;

  const orderRepo = {
    findById: () =>
      Promise.resolve(opts.order === undefined ? fakeOrder() : opts.order),
  } as unknown as NonNullable<AdherenceTriggerHandlerOptions["orderRepo"]>;

  const refillRepo = {
    findById: () =>
      Promise.resolve(opts.refill === undefined ? fakeRefill() : opts.refill),
  } as unknown as NonNullable<AdherenceTriggerHandlerOptions["refillRepo"]>;

  return {
    handler: createAdherenceTriggerHandler({ engine, orderRepo, refillRepo }),
    engineCalls,
  };
}

// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "supports() — true for delivery.completed, false for others",
  fn: () => {
    const { handler } = buildHandler({});
    assert(handler.supports(record({ orderId: ORDER_ID })));
    assertEquals(
      handler.supports(record({ orderId: ORDER_ID }, "order.paid")),
      false,
    );
  },
});

Deno.test({
  ...testOpts,
  name: "happy path — resolves order → refill → plan, calls engine once",
  fn: async () => {
    const { handler, engineCalls } = buildHandler({});
    await handler.handle(record());
    assertEquals(engineCalls.length, 1);
    assertEquals(engineCalls[0].planId, PLAN_ID);
  },
});

Deno.test({
  ...testOpts,
  name: "missing orderId in payload → no engine call (skip, not error)",
  fn: async () => {
    const { handler, engineCalls } = buildHandler({});
    await handler.handle(record({}));
    assertEquals(engineCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "order not found → no engine call (skip)",
  fn: async () => {
    const { handler, engineCalls } = buildHandler({ order: null });
    await handler.handle(record());
    assertEquals(engineCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "order has no refillRequestId (first-cycle dispense) → silently skip",
  fn: async () => {
    const { handler, engineCalls } = buildHandler({
      order: fakeOrder(null),
    });
    await handler.handle(record());
    assertEquals(engineCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "refill not found → no engine call (skip)",
  fn: async () => {
    const { handler, engineCalls } = buildHandler({ refill: null });
    await handler.handle(record());
    assertEquals(engineCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "engine errors bubble so the publisher retries",
  fn: async () => {
    const { handler } = buildHandler({ engineThrows: true });
    await assertRejects(() => handler.handle(record()), Error, "engine boom");
  },
});
