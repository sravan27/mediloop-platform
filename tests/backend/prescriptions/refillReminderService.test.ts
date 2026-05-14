/**
 * Phase 2 PR 9 — unit tests for RefillReminderService.
 *
 * Focus: Choice 3.B idempotency cursor. The reminder sweep MUST NOT
 * create duplicate refill_requests when run twice for the same
 * due plan.
 *
 * Coverage:
 *   - happy path: due plan, no open request -> creates one + clears
 *     next_eligible_refill_date + emits two outbox events.
 *   - duplicate reminder: plan already has an open request ->
 *     no-op skip, outbox is silent.
 *   - exhausted plan (refillsUsed >= totalAllowedRefills) -> skip.
 *   - paused / ended plan slipped through -> skip without error.
 *   - sweep continues past per-plan errors (independence guarantee).
 *   - cutoffDate filter is forwarded to the repository.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { RefillReminderService } from "../../../backend/modules/prescriptions/services/refillReminderService.ts";
import type {
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PLAN_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const REQUEST_ID = "44444444-4444-4444-8444-444444444444";

function fakePlan(overrides: Partial<RecurringPrescriptionPlan> = {}): RecurringPrescriptionPlan {
  return {
    id: PLAN_ID,
    prescriptionId: "rx-1",
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
    cycleType: "days_supply",
    cycleDays: 30,
    totalAllowedRefills: 5,
    refillsUsed: 0,
    startDate: "2026-05-13",
    endDate: null,
    nextEligibleRefillDate: "2026-05-14",
    status: "active",
    requiresDoctorApprovalEachTime: true,
    notes: null,
    createdAt: "2026-05-13T08:00:00.000Z",
    updatedAt: "2026-05-13T08:00:00.000Z",
    ...overrides,
  };
}

function fakeRequest(overrides: Partial<RefillRequest> = {}): RefillRequest {
  return {
    id: REQUEST_ID,
    recurringPlanId: PLAN_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
    triggeredBy: "system",
    status: "pending_doctor_approval",
    pharmacyTenantId: null,
    resultingOrderId: null,
    doctorDecisionUserId: null,
    doctorDecisionAt: null,
    doctorRejectionReason: null,
    createdAt: "2026-05-14T00:00:00.000Z",
    updatedAt: "2026-05-14T00:00:00.000Z",
    ...overrides,
  };
}

interface Calls {
  listDueForReminder: number;
  findOpenForPlan: number;
  requestCreate: number;
  setNextEligible: Array<string | null>;
  outbox: Array<{ eventType: string; aggregateId: string }>;
  tx: number;
  cutoffDate: string | null;
}

function makeService(opts: {
  due?: RecurringPrescriptionPlan[];
  /** Returned by `findOpenForPlan` on EACH call. Length controls
   *  the per-plan stub sequence so the in-tx re-check can simulate
   *  a TOCTOU race. If undefined, always returns null. */
  openForPlanSequence?: Array<RefillRequest | null>;
  createdRequest?: RefillRequest;
  /** Make `requestRepo.create` throw on the Nth call (1-indexed) so
   *  we can exercise the sweep's error tolerance. */
  throwOnCreateForPlanId?: string;
}): { service: RefillReminderService; calls: Calls } {
  const calls: Calls = {
    listDueForReminder: 0,
    findOpenForPlan: 0,
    requestCreate: 0,
    setNextEligible: [],
    outbox: [],
    tx: 0,
    cutoffDate: null,
  };

  const sequence = opts.openForPlanSequence ?? [];
  let sequenceIdx = 0;

  const planRepo = {
    listDueForReminder: (cutoff: string) => {
      calls.listDueForReminder++;
      calls.cutoffDate = cutoff;
      return Promise.resolve(opts.due ?? []);
    },
    setNextEligibleRefillDate: (_planId: string, nextDate: string | null) => {
      calls.setNextEligible.push(nextDate);
      return Promise.resolve(fakePlan());
    },
  } as unknown as ConstructorParameters<typeof RefillReminderService>[0];

  const requestRepo = {
    findOpenForPlan: () => {
      calls.findOpenForPlan++;
      const v = sequence[sequenceIdx++] ?? null;
      return Promise.resolve(v);
    },
    create: (input: { recurringPlanId: string }) => {
      calls.requestCreate++;
      if (
        opts.throwOnCreateForPlanId &&
        input.recurringPlanId === opts.throwOnCreateForPlanId
      ) {
        return Promise.reject(new Error("simulated db failure"));
      }
      return Promise.resolve(opts.createdRequest ?? fakeRequest());
    },
  } as unknown as ConstructorParameters<typeof RefillReminderService>[1];

  const outbox = {
    appendEvent: (input: {
      eventType: string;
      aggregateId: string;
    }) => {
      calls.outbox.push({
        eventType: input.eventType,
        aggregateId: input.aggregateId,
      });
      return Promise.resolve(undefined as unknown);
    },
  } as unknown as ConstructorParameters<typeof RefillReminderService>[2];

  const tx = (async <T>(fn: (r: QueryRunner) => Promise<T>) => {
    calls.tx++;
    return await fn({} as QueryRunner);
  }) as unknown as ConstructorParameters<typeof RefillReminderService>[3];

  const service = new RefillReminderService(planRepo, requestRepo, outbox, tx);
  return { service, calls };
}

// =========================================================

Deno.test("runSweep — due plan, no open request: creates request + 2 outbox events + clears next_eligible_refill_date", testOpts, async () => {
  const { service, calls } = makeService({
    due: [fakePlan()],
    openForPlanSequence: [null, null], // outside-tx + inside-tx checks
  });
  const result = await service.runSweep({ cutoffDate: "2026-05-14" });
  assertEquals(result.scanned, 1);
  assertEquals(result.created, 1);
  assertEquals(result.skippedDuplicate, 0);
  assertEquals(result.errors.length, 0);
  assertEquals(calls.requestCreate, 1);
  assertEquals(calls.setNextEligible[0], null);
  assertEquals(calls.outbox.length, 2);
  assertEquals(calls.outbox[0].eventType, "refill.request_created");
  assertEquals(calls.outbox[1].eventType, "refill.doctor_notified");
  assertEquals(calls.cutoffDate, "2026-05-14");
});

Deno.test("runSweep — Choice 3.B: duplicate reminder is a no-op (existing open request)", testOpts, async () => {
  // Plan is due AND already has an open pending_doctor_approval request.
  const { service, calls } = makeService({
    due: [fakePlan()],
    openForPlanSequence: [fakeRequest()],
  });
  const result = await service.runSweep({ cutoffDate: "2026-05-14" });
  assertEquals(result.scanned, 1);
  assertEquals(result.created, 0);
  assertEquals(result.skippedDuplicate, 1);
  assertEquals(calls.requestCreate, 0);
  assertEquals(calls.outbox.length, 0);
  assertEquals(calls.setNextEligible.length, 0);
});

Deno.test("runSweep — duplicate reminder catches an APPROVED in-flight request, not just pending", testOpts, async () => {
  const { service, calls } = makeService({
    due: [fakePlan()],
    openForPlanSequence: [fakeRequest({ status: "approved" })],
  });
  const result = await service.runSweep({});
  assertEquals(result.skippedDuplicate, 1);
  assertEquals(result.created, 0);
  assertEquals(calls.requestCreate, 0);
});

Deno.test("runSweep — exhausted plan (refillsUsed >= total) is skipped", testOpts, async () => {
  const { service, calls } = makeService({
    due: [
      fakePlan({ refillsUsed: 5, totalAllowedRefills: 5 }),
    ],
    openForPlanSequence: [null],
  });
  const result = await service.runSweep({});
  assertEquals(result.skippedExhausted, 1);
  assertEquals(result.created, 0);
  assertEquals(calls.requestCreate, 0);
});

Deno.test("runSweep — paused plan slipping through is skipped (defence in depth)", testOpts, async () => {
  const { service, calls } = makeService({
    due: [fakePlan({ status: "paused" })],
    openForPlanSequence: [null],
  });
  const result = await service.runSweep({});
  assertEquals(result.skippedExhausted, 1);
  assertEquals(calls.requestCreate, 0);
});

Deno.test("runSweep — TOCTOU: in-tx re-check finds a new open request -> skip without insert", testOpts, async () => {
  const { service, calls } = makeService({
    due: [fakePlan()],
    // Outside-tx: empty. Inside-tx: a concurrent sweep beat us to it.
    openForPlanSequence: [null, fakeRequest()],
  });
  const result = await service.runSweep({});
  assertEquals(result.skippedDuplicate, 1);
  assertEquals(result.created, 0);
  assertEquals(calls.requestCreate, 0);
  // Tx still ran (the re-check happened inside it).
  assertEquals(calls.tx, 1);
});

Deno.test("runSweep — per-plan errors are caught: surviving plans still process", testOpts, async () => {
  const planA = fakePlan({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" });
  const planB = fakePlan({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" });
  const { service, calls } = makeService({
    due: [planA, planB],
    // PlanA: outside null, inside null (then create throws).
    // PlanB: outside null, inside null (create succeeds).
    openForPlanSequence: [null, null, null, null],
    throwOnCreateForPlanId: planA.id,
  });
  const result = await service.runSweep({});
  assertEquals(result.scanned, 2);
  assertEquals(result.created, 1);
  assertEquals(result.errors.length, 1);
  assertEquals(result.errors[0].planId, planA.id);
  assertEquals(calls.requestCreate, 2);
});

Deno.test("runSweep — default cutoffDate is today (YYYY-MM-DD)", testOpts, async () => {
  const { service, calls } = makeService({ due: [] });
  await service.runSweep({});
  assert(calls.cutoffDate !== null);
  assert(/^\d{4}-\d{2}-\d{2}$/.test(calls.cutoffDate!));
});

Deno.test("processPlan — directly callable (used by future event-driven retries)", testOpts, async () => {
  const { service, calls } = makeService({
    openForPlanSequence: [null, null],
  });
  const out = await service.processPlan(fakePlan());
  assertEquals(out.outcome, "created");
  assertEquals(calls.requestCreate, 1);
});

Deno.test("processPlan — exhausted plan returns skipped_exhausted (no DB writes)", testOpts, async () => {
  const { service, calls } = makeService({});
  const out = await service.processPlan(
    fakePlan({ refillsUsed: 5, totalAllowedRefills: 5 }),
  );
  assertEquals(out.outcome, "skipped_exhausted");
  assertEquals(calls.requestCreate, 0);
});
