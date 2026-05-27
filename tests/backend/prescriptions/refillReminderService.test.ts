/**
 * Phase 2 PR 9 + PR 10 — unit tests for RefillReminderService.
 *
 * Focus: Choice 3.B idempotency cursor. The reminder sweep MUST NOT
 * create duplicate refill_requests when run twice for the same
 * due plan.
 *
 * PR 10 changed the outbox emission policy (Choice B): the sweep now
 * emits exactly ONE `refill.reminder_due` event per created request
 * (instead of `refill.request_created` + `refill.doctor_notified`).
 * The handler reads the single event and fans out to BOTH patient
 * and prescriber. Payload is enriched with prescriber + prescription
 * metadata pulled from a `PrescriptionRepository` lookup.
 *
 * Coverage:
 *   - happy path: due plan, no open request -> creates one + clears
 *     next_eligible_refill_date + emits exactly one outbox event
 *     (`refill.reminder_due`) with the enriched payload.
 *   - duplicate reminder: plan already has an open request ->
 *     no-op skip, outbox is silent.
 *   - exhausted plan (refillsUsed >= totalAllowedRefills) -> skip.
 *   - paused / ended plan slipped through -> skip without error.
 *   - sweep continues past per-plan errors (independence guarantee).
 *   - cutoffDate filter is forwarded to the repository.
 *   - missing prescription row -> payload falls back to nulls but
 *     the request is still created (handler surfaces as failure).
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { RefillReminderService } from "../../../backend/modules/prescriptions/services/refillReminderService.ts";
import type {
  Prescription,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PLAN_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const REQUEST_ID = "44444444-4444-4444-8444-444444444444";
const RX_ID = "55555555-5555-4555-8555-555555555555";
const PRESCRIBER_ID = "66666666-6666-4666-8666-666666666666";
const PROFESSIONAL_TENANT_ID = "77777777-7777-4777-8777-777777777777";
function fakePrescription(
  overrides: Partial<Prescription> = {},
): Prescription {
  // The repo type carries many fields the reminder service does not
  // read; we cast a minimal happy-path shape through `unknown` to
  // avoid wiring every column.
  const base = {
    id: RX_ID,
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: PRESCRIBER_ID,
    prescriberType: "doctor",
    professionalTenantId: PROFESSIONAL_TENANT_ID,
    ...overrides,
  };
  return base as unknown as Prescription;
}

function fakePlan(overrides: Partial<RecurringPrescriptionPlan> = {}): RecurringPrescriptionPlan {
  return {
    id: PLAN_ID,
    prescriptionId: RX_ID,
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
    securedRefillMode: "inherit",
    lastReminderSentAt: null,
    lastReminderDueDate: null,
    notes: null,
    createdAt: "2026-05-13T08:00:00.000Z",
    updatedAt: "2026-05-13T08:00:00.000Z",
    ...overrides,
  } as RecurringPrescriptionPlan;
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
    securedArtifactId: null,
    reviewStatus: "pending_review",
    reviewNote: null,
    reviewedByUserId: null,
    reviewedByMembershipId: null,
    reviewedAt: null,
    followUpRequestedAt: null,
    manualReviewRequiredAt: null,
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
  outbox: Array<
    {
      eventType: string;
      aggregateId: string;
      tenantId: string | null;
      payload: Record<string, unknown>;
    }
  >;
  tx: number;
  cutoffDate: string | null;
  prescriptionLookups: string[];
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
  /** Override what `prescriptionRepo.findById` returns. Default:
   *  fakePrescription(). Pass `null` to simulate a missing row. */
  prescription?: Prescription | null;
}): { service: RefillReminderService; calls: Calls } {
  const calls: Calls = {
    listDueForReminder: 0,
    findOpenForPlan: 0,
    requestCreate: 0,
    setNextEligible: [],
    outbox: [],
    tx: 0,
    cutoffDate: null,
    prescriptionLookups: [],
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
      tenantId?: string | null;
      payload?: Record<string, unknown>;
    }) => {
      calls.outbox.push({
        eventType: input.eventType,
        aggregateId: input.aggregateId,
        tenantId: input.tenantId ?? null,
        payload: input.payload ?? {},
      });
      return Promise.resolve(undefined as unknown);
    },
  } as unknown as ConstructorParameters<typeof RefillReminderService>[2];

  const tx = (async <T>(fn: (r: QueryRunner) => Promise<T>) => {
    calls.tx++;
    return await fn({} as QueryRunner);
  }) as unknown as ConstructorParameters<typeof RefillReminderService>[3];

  const prescriptionRepo = {
    findById: (id: string) => {
      calls.prescriptionLookups.push(id);
      const value = opts.prescription === undefined
        ? fakePrescription()
        : opts.prescription;
      return Promise.resolve(value);
    },
  } as unknown as ConstructorParameters<typeof RefillReminderService>[4];

  const service = new RefillReminderService(
    planRepo,
    requestRepo,
    outbox,
    tx,
    prescriptionRepo,
  );
  return { service, calls };
}

// =========================================================

Deno.test("runSweep — due plan, no open request: creates request + exactly 1 refill.reminder_due event + clears next_eligible_refill_date", testOpts, async () => {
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
  // PR 10 Choice B: exactly ONE outbox event. The notification
  // handler fans out to patient + doctor from this single event.
  assertEquals(calls.outbox.length, 1);
  assertEquals(calls.outbox[0].eventType, "refill.reminder_due");
  assertEquals(calls.cutoffDate, "2026-05-14");
});

Deno.test("runSweep — refill.reminder_due payload carries prescriber + prescription metadata for the notification handler", testOpts, async () => {
  const { service, calls } = makeService({
    due: [fakePlan()],
    openForPlanSequence: [null, null],
  });
  await service.runSweep({});
  assertEquals(calls.prescriptionLookups, [RX_ID]);
  assertEquals(calls.outbox.length, 1);
  const event = calls.outbox[0];
  assertEquals(event.eventType, "refill.reminder_due");
  assertEquals(event.tenantId, PROFESSIONAL_TENANT_ID);
  const p = event.payload;
  assertEquals(p.refillRequestId, REQUEST_ID);
  assertEquals(p.recurringPlanId, PLAN_ID);
  assertEquals(p.prescriptionId, RX_ID);
  assertEquals(p.prescriptionItemId, ITEM_ID);
  assertEquals(p.patientId, PATIENT_ID);
  assertEquals(p.animalId, null);
  assertEquals(p.prescriberUserId, PRESCRIBER_ID);
  assertEquals(p.prescriberType, "doctor");
  assertEquals(p.professionalTenantId, PROFESSIONAL_TENANT_ID);
  assertEquals(p.cycleType, "days_supply");
  assertEquals(p.triggeredBy, "system");
  assertEquals(p.pharmacyTenantId, null);
  assertEquals(p.planRefillsRemaining, 5);
});

Deno.test("runSweep — animal prescription propagates animalId + prescriberType=veterinarian on the outbox payload", testOpts, async () => {
  const { service, calls } = makeService({
    due: [fakePlan()],
    openForPlanSequence: [null, null],
    prescription: fakePrescription({
      animalId: "animal-1",
      prescriberType: "veterinarian",
    }),
  });
  await service.runSweep({});
  const p = calls.outbox[0].payload;
  assertEquals(p.animalId, "animal-1");
  assertEquals(p.prescriberType, "veterinarian");
});

Deno.test("runSweep — missing prescription: refill still created, payload falls back to nulls (handler surfaces as failure)", testOpts, async () => {
  const { service, calls } = makeService({
    due: [fakePlan()],
    openForPlanSequence: [null, null],
    prescription: null,
  });
  const result = await service.runSweep({});
  assertEquals(result.created, 1);
  assertEquals(calls.outbox.length, 1);
  const p = calls.outbox[0].payload;
  assertEquals(p.prescriberUserId, null);
  assertEquals(p.prescriberType, null);
  assertEquals(p.professionalTenantId, null);
  assertEquals(p.animalId, null);
  // Other fields still populated from the plan.
  assertEquals(p.refillRequestId, REQUEST_ID);
  assertEquals(p.recurringPlanId, PLAN_ID);
  assertEquals(p.patientId, PATIENT_ID);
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
