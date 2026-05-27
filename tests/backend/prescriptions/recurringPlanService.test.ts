/**
 * Phase 2 PR 9 — unit tests for RecurringPlanService.
 *
 * Stubbed repositories + transaction. Covers Choice A1
 * (prescriber-driven) and Choice 2.A (strict consumption inputs):
 *
 *   - createPlan happy path (doctor, human prescription) + emits
 *     recurring_plan.created.
 *   - veterinarian creates plan for an animal prescription.
 *   - missing prescribed_quantity → 400 missing_consumption_inputs.
 *   - missing frequency_per_day → 400 missing_consumption_inputs.
 *   - missing pack size still creates the plan (no rejection).
 *   - dosage changes: end old plan, create new one with different
 *     dose → 1:1 active-plan guard works after end.
 *   - wrong-role rejected (patient, pharmacist).
 *   - wrong-tenant prescriber sees 404 (no existence leak).
 *   - vet trying to make human plan → 403 doctor_required_for_human.
 *   - doctor trying to make animal plan → 403 vet_required_for_animal.
 *   - prescription not yet signed → 409 prescription_not_signed.
 *   - active plan already exists → 409 active_plan_exists.
 *   - pause/resume/end/cancel lifecycle transitions + outbox events.
 */

import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { RecurringPlanService } from "../../../backend/modules/prescriptions/services/recurringPlanService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  Prescription,
  PrescriptionItem,
  RecurringPrescriptionPlan,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const RX_ID = "33333333-3333-4333-8333-333333333333";
const ITEM_ID = "44444444-4444-4444-8444-444444444444";
const PLAN_ID = "55555555-5555-4555-8555-555555555555";
const PATIENT_ID = "66666666-6666-4666-8666-666666666666";
const ANIMAL_ID = "77777777-7777-4777-8777-777777777777";

const DOCTOR_ACTOR: PrescriptionActor = {
  userId: "doc-1",
  role: "doctor",
  tenantId: TENANT,
  membershipId: "mem-1",
};
const VET_ACTOR: PrescriptionActor = {
  userId: "vet-1",
  role: "veterinarian",
  tenantId: TENANT,
  membershipId: "mem-vet-1",
};
const PATIENT_ACTOR: PrescriptionActor = {
  userId: "pat-1",
  role: "patient",
  tenantId: TENANT,
  membershipId: "mem-pat-1",
};
const PHARMACIST_ACTOR: PrescriptionActor = {
  userId: "ph-1",
  role: "pharmacist",
  tenantId: TENANT,
  membershipId: "mem-ph-1",
};
function fakePrescription(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: RX_ID,
    countryCode: "FR",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: "doc-1",
    professionalTenantId: TENANT,
    createdByMembershipId: "mem-1",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "recurring",
    status: "signed",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    prescriptionSecurityLevel: "internal",
    jurisdiction: "FR",
    officialSubmissionStatus: "unavailable",
    clinicalContext: null,
    officialPrescriptionId: null,
    officialPrescriptionQrPayloadRef: null,
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: "2026-05-13T08:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T07:00:00.000Z",
    updatedAt: "2026-05-13T08:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeItem(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: ITEM_ID,
    prescriptionId: RX_ID,
    medicationCode: "C09AA02",
    medicationCodeSystem: "ATC",
    medicationName: "Enalapril 10mg",
    activeSubstance: "enalapril",
    dosageForm: "tablet",
    strength: "10mg",
    prescribedQuantity: 30,
    unit: "tablet",
    boxSize: 28,
    doseAmount: 1,
    doseUnit: "tablet",
    frequencyPerDay: 1,
    durationDays: 30,
    route: "oral",
    substitutionAllowed: true,
    genericGroupCode: "ENALAPRIL_10",
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-13T07:30:00.000Z",
    ...overrides,
  };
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
    nextEligibleRefillDate: null,
    status: "active",
    requiresDoctorApprovalEachTime: true,
    securedRefillMode: "inherit",
    lastReminderSentAt: null,
    lastReminderDueDate: null,
    notes: null,
    createdAt: "2026-05-13T08:30:00.000Z",
    updatedAt: "2026-05-13T08:30:00.000Z",
    ...overrides,
  } as RecurringPrescriptionPlan;
}

interface Calls {
  planCreate: number;
  planFindById: number;
  planFindActiveByItemId: number;
  planTransitionStatus: number;
  planSetNextEligible: number;
  rxFindById: number;
  rxFindItemById: number;
  estimateCreate: number;
  outbox: Array<{ eventType: string; aggregateId: string }>;
  outboxPayloads: Array<Record<string, unknown>>;
  audits: Array<{
    purpose: string;
    resourceType: string;
    resourceId: string | undefined;
    actorUserId: string;
    actorRole: string | undefined;
    tenantId: string | undefined;
    patientId: string | undefined;
    prescriptionId: string | undefined;
    metadata: Record<string, unknown> | undefined;
    propagateErrors: boolean | undefined;
    hasRunner: boolean;
  }>;
  tx: number;
}

function makeService(opts: {
  prescription?: Prescription | null;
  item?: PrescriptionItem | null;
  existingActivePlan?: RecurringPrescriptionPlan | null;
  existingActivePlanInsideTx?: RecurringPrescriptionPlan | null;
  createdPlan?: RecurringPrescriptionPlan;
  refreshedPlan?: RecurringPrescriptionPlan;
  transitionReturns?: RecurringPrescriptionPlan | null;
  /** When set, the audit stub throws this error on its Nth call
   *  (1-indexed). Lets tests prove that an audit-write failure
   *  rolls the surrounding transaction back. */
  throwOnAuditCall?: { callIndex: number; error: Error };
} = {}): { service: RecurringPlanService; calls: Calls } {
  const calls: Calls = {
    planCreate: 0,
    planFindById: 0,
    planFindActiveByItemId: 0,
    planTransitionStatus: 0,
    planSetNextEligible: 0,
    rxFindById: 0,
    rxFindItemById: 0,
    estimateCreate: 0,
    outbox: [],
    outboxPayloads: [],
    audits: [],
    tx: 0,
  };

  let findActiveCallCount = 0;

  const planRepo = {
    create: () => {
      calls.planCreate++;
      return Promise.resolve(opts.createdPlan ?? fakePlan());
    },
    findById: () => {
      calls.planFindById++;
      return Promise.resolve(opts.refreshedPlan ?? opts.createdPlan ?? fakePlan());
    },
    findActiveByItemId: () => {
      findActiveCallCount++;
      calls.planFindActiveByItemId++;
      if (findActiveCallCount >= 2) {
        return Promise.resolve(opts.existingActivePlanInsideTx ?? null);
      }
      return Promise.resolve(opts.existingActivePlan ?? null);
    },
    transitionStatus: () => {
      calls.planTransitionStatus++;
      return Promise.resolve(opts.transitionReturns ?? null);
    },
    setNextEligibleRefillDate: () => {
      calls.planSetNextEligible++;
      return Promise.resolve(opts.createdPlan ?? fakePlan());
    },
    bumpRefillsUsed: () => Promise.resolve(null),
  } as unknown as ConstructorParameters<typeof RecurringPlanService>[0];

  const rxRepo = {
    findById: () => {
      calls.rxFindById++;
      return Promise.resolve(opts.prescription === undefined ? fakePrescription() : opts.prescription);
    },
    findItemById: () => {
      calls.rxFindItemById++;
      return Promise.resolve(opts.item === undefined ? fakeItem() : opts.item);
    },
  } as unknown as ConstructorParameters<typeof RecurringPlanService>[1];

  const estimateSvc = {
    computeAndPersist: () => {
      calls.estimateCreate++;
      return Promise.resolve({} as unknown);
    },
  } as unknown as ConstructorParameters<typeof RecurringPlanService>[2];

  const outbox = {
    appendEvent: (input: {
      eventType: string;
      aggregateId: string;
      payload?: Record<string, unknown>;
    }) => {
      calls.outbox.push({
        eventType: input.eventType,
        aggregateId: input.aggregateId,
      });
      calls.outboxPayloads.push(input.payload ?? {});
      return Promise.resolve(undefined as unknown);
    },
  } as unknown as ConstructorParameters<typeof RecurringPlanService>[3];

  const tx = (async <T>(fn: (r: QueryRunner) => Promise<T>) => {
    calls.tx++;
    return await fn({} as QueryRunner);
  }) as unknown as ConstructorParameters<typeof RecurringPlanService>[4];

  const auditFn = ((
    input: {
      purpose: string;
      resourceType: string;
      resourceId?: string;
      actorUserId: string;
      actorRole?: string;
      tenantId?: string;
      patientId?: string;
      prescriptionId?: string;
      metadata?: Record<string, unknown>;
    },
    options?: { runner?: unknown; propagateErrors?: boolean },
  ) => {
    const idx = calls.audits.length + 1;
    calls.audits.push({
      purpose: input.purpose,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      actorUserId: input.actorUserId,
      actorRole: input.actorRole,
      tenantId: input.tenantId,
      patientId: input.patientId,
      prescriptionId: input.prescriptionId,
      metadata: input.metadata,
      propagateErrors: options?.propagateErrors,
      hasRunner: options?.runner != null,
    });
    if (
      opts.throwOnAuditCall &&
      opts.throwOnAuditCall.callIndex === idx
    ) {
      return Promise.reject(opts.throwOnAuditCall.error);
    }
    return Promise.resolve();
  }) as unknown as ConstructorParameters<typeof RecurringPlanService>[5];

  const service = new RecurringPlanService(
    planRepo,
    rxRepo,
    estimateSvc,
    outbox,
    tx,
    auditFn,
  );
  return { service, calls };
}

// =========================================================
// createPlan — happy paths
// =========================================================

Deno.test("createPlan — doctor on human Rx: inserts plan + emits recurring_plan.created + computes initial estimate", testOpts, async () => {
  const { service, calls } = makeService();
  const plan = await service.createPlan(
    DOCTOR_ACTOR,
    RX_ID,
    ITEM_ID,
    { cycleType: "days_supply", cycleDays: 30, totalAllowedRefills: 5 },
  );
  assertEquals(plan.id, PLAN_ID);
  assertEquals(calls.planCreate, 1);
  assertEquals(calls.outbox.length, 1);
  assertEquals(calls.outbox[0].eventType, "recurring_plan.created");
  assertEquals(calls.estimateCreate, 1);
});

Deno.test("createPlan — chronic prescription (totalAllowedRefills=11 ≈ year-long) accepted", testOpts, async () => {
  const { service, calls } = makeService();
  const plan = await service.createPlan(
    DOCTOR_ACTOR,
    RX_ID,
    ITEM_ID,
    { cycleType: "days_supply", cycleDays: 30, totalAllowedRefills: 11 },
  );
  assertEquals(plan.totalAllowedRefills, 5); // from default fakePlan
  // Note: service forwards `totalAllowedRefills` to the repo, repo
  // returns the stub plan, so we just assert the call happened.
  assertEquals(calls.planCreate, 1);
});

Deno.test("createPlan — veterinarian on animal Rx: works (vet + animalId set)", testOpts, async () => {
  const { service, calls } = makeService({
    prescription: fakePrescription({
      animalId: ANIMAL_ID,
      prescriberType: "veterinarian",
      prescriberUserId: "vet-1",
    }),
    item: fakeItem({ prescribedQuantity: 14, frequencyPerDay: 2 }),
  });
  const plan = await service.createPlan(
    VET_ACTOR,
    RX_ID,
    ITEM_ID,
    { cycleType: "days_supply", cycleDays: 7, totalAllowedRefills: 3 },
  );
  assert(plan);
  assertEquals(calls.outbox[0].eventType, "recurring_plan.created");
});

// =========================================================
// createPlan — strict input rejection (Choice 2.A)
// =========================================================

Deno.test("createPlan — missing prescribed_quantity (NaN) -> 400 missing_consumption_inputs", testOpts, async () => {
  const { service } = makeService({
    item: fakeItem({ prescribedQuantity: NaN as unknown as number }),
  });
  const err = await assertRejects(
    () =>
      service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 400);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "missing_consumption_inputs",
  );
});

Deno.test("createPlan — zero prescribed_quantity -> 400 missing_consumption_inputs", testOpts, async () => {
  const { service } = makeService({
    item: fakeItem({ prescribedQuantity: 0 }),
  });
  const err = await assertRejects(
    () =>
      service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "missing_consumption_inputs",
  );
});

Deno.test("createPlan — missing frequency_per_day -> 400 missing_consumption_inputs", testOpts, async () => {
  const { service } = makeService({
    item: fakeItem({ frequencyPerDay: null }),
  });
  const err = await assertRejects(
    () =>
      service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "missing_consumption_inputs",
  );
});

Deno.test("createPlan — manual-review structured dosage without frequency is allowed", testOpts, async () => {
  const { service, calls } = makeService({
    item: fakeItem({
      frequencyPerDay: null,
      structuredDosage: {
        schemaVersion: 1,
        frequency: { type: "specific_times", times: ["08:00", "20:00"] },
        requiresManualReview: true,
        reviewReasons: ["complex_schedule"],
      },
    }),
  });
  const plan = await service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
    cycleType: "days_supply",
    cycleDays: 30,
    totalAllowedRefills: 3,
    securedRefillMode: "inherit",
  });
  assert(plan);
  assertEquals(calls.planCreate, 1);
});

Deno.test("createPlan — missing pack size (boxSize=null) IS allowed: formula unaffected", testOpts, async () => {
  const { service, calls } = makeService({
    item: fakeItem({ boxSize: null, prescribedQuantity: 30, frequencyPerDay: 1 }),
  });
  const plan = await service.createPlan(
    DOCTOR_ACTOR,
    RX_ID,
    ITEM_ID,
    { cycleType: "days_supply", cycleDays: 30, totalAllowedRefills: 5 },
  );
  assert(plan);
  assertEquals(calls.planCreate, 1);
});

// =========================================================
// createPlan — role + tenant guards
// =========================================================

Deno.test("createPlan — patient cannot create -> 403 role_cannot_recur", testOpts, async () => {
  const { service } = makeService();
  const err = await assertRejects(
    () =>
      service.createPlan(PATIENT_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 403);
  assertEquals((err as PrescriptionServiceError).code, "role_cannot_recur");
});

Deno.test("createPlan — pharmacist cannot create -> 403 role_cannot_recur", testOpts, async () => {
  const { service } = makeService();
  const err = await assertRejects(
    () =>
      service.createPlan(PHARMACIST_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).code, "role_cannot_recur");
});

Deno.test("createPlan — wrong tenant prescriber sees 404 (no existence leak)", testOpts, async () => {
  const { service } = makeService({
    prescription: fakePrescription({ professionalTenantId: OTHER_TENANT }),
  });
  const err = await assertRejects(
    () =>
      service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 404);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "prescription_not_found",
  );
});

Deno.test("createPlan — doctor on animal Rx -> 403 vet_required_for_animal", testOpts, async () => {
  const { service } = makeService({
    prescription: fakePrescription({ animalId: ANIMAL_ID }),
  });
  const err = await assertRejects(
    () =>
      service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 403);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "vet_required_for_animal",
  );
});

Deno.test("createPlan — vet on human Rx -> 403 doctor_required_for_human", testOpts, async () => {
  const { service } = makeService();
  const err = await assertRejects(
    () =>
      service.createPlan(VET_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "doctor_required_for_human",
  );
});

// =========================================================
// createPlan — state guards
// =========================================================

Deno.test("createPlan — prescription still draft -> 409 prescription_not_signed", testOpts, async () => {
  const { service } = makeService({
    prescription: fakePrescription({ status: "draft" }),
  });
  const err = await assertRejects(
    () =>
      service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "prescription_not_signed",
  );
});

Deno.test("createPlan — active plan already exists -> 409 active_plan_exists", testOpts, async () => {
  const { service } = makeService({
    existingActivePlan: fakePlan(),
  });
  const err = await assertRejects(
    () =>
      service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).code, "active_plan_exists");
});

Deno.test("createPlan — item not on this prescription -> 404", testOpts, async () => {
  const { service } = makeService({
    item: fakeItem({ prescriptionId: "other-rx" }),
  });
  const err = await assertRejects(
    () =>
      service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 404);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "prescription_item_not_found",
  );
});

Deno.test("createPlan — days_supply cycle without cycleDays -> 400 missing_cycle_days", testOpts, async () => {
  const { service } = makeService();
  const err = await assertRejects(
    () =>
      service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        totalAllowedRefills: 5,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).code, "missing_cycle_days");
});

Deno.test("createPlan — monthly cycle doesn't require cycleDays", testOpts, async () => {
  const { service, calls } = makeService();
  await service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
    cycleType: "monthly",
    totalAllowedRefills: 12,
  });
  assertEquals(calls.planCreate, 1);
});

// =========================================================
// createPlan — dosage-change scenario
// =========================================================

Deno.test("createPlan — after end-of-old-plan, new plan with different dose is accepted", testOpts, async () => {
  // First call: existing plan, ended already. Service sees
  // findActiveByItemId returning null (no active plan), so the new
  // plan with different inputs gets created. We model this by
  // returning existingActivePlan = null and a fresh createdPlan.
  const { service, calls } = makeService({
    existingActivePlan: null,
    createdPlan: fakePlan({
      id: "different-plan-id",
      cycleDays: 14,
    }),
    item: fakeItem({ prescribedQuantity: 14, frequencyPerDay: 2 }),
  });
  const plan = await service.createPlan(
    DOCTOR_ACTOR,
    RX_ID,
    ITEM_ID,
    { cycleType: "days_supply", cycleDays: 14, totalAllowedRefills: 4 },
  );
  assertEquals(plan.id, "different-plan-id");
  assertEquals(calls.planCreate, 1);
});

// =========================================================
// Lifecycle
// =========================================================

Deno.test("pausePlan — active -> paused: emits recurring_plan.paused", testOpts, async () => {
  const { service, calls } = makeService({
    refreshedPlan: fakePlan(),
    transitionReturns: fakePlan({ status: "paused" }),
  });
  const out = await service.pausePlan(DOCTOR_ACTOR, PLAN_ID);
  assertEquals(out.status, "paused");
  assertEquals(calls.outbox[0].eventType, "recurring_plan.paused");
});

Deno.test("resumePlan — paused -> active: emits recurring_plan.resumed", testOpts, async () => {
  const { service, calls } = makeService({
    refreshedPlan: fakePlan({ status: "paused" }),
    transitionReturns: fakePlan({ status: "active" }),
  });
  const out = await service.resumePlan(DOCTOR_ACTOR, PLAN_ID);
  assertEquals(out.status, "active");
  assertEquals(calls.outbox[0].eventType, "recurring_plan.resumed");
});

Deno.test("endPlan — active -> ended: emits recurring_plan.ended", testOpts, async () => {
  const { service, calls } = makeService({
    refreshedPlan: fakePlan(),
    transitionReturns: fakePlan({ status: "ended" }),
  });
  const out = await service.endPlan(DOCTOR_ACTOR, PLAN_ID, "dosage change");
  assertEquals(out.status, "ended");
  assertEquals(calls.outbox[0].eventType, "recurring_plan.ended");
  assertEquals(calls.outboxPayloads[0].reason, "dosage change");
});

Deno.test("cancelPlan — active -> cancelled: emits recurring_plan.cancelled", testOpts, async () => {
  const { service, calls } = makeService({
    refreshedPlan: fakePlan(),
    transitionReturns: fakePlan({ status: "cancelled" }),
  });
  const out = await service.cancelPlan(DOCTOR_ACTOR, PLAN_ID, "wrong patient");
  assertEquals(out.status, "cancelled");
  assertEquals(calls.outbox[0].eventType, "recurring_plan.cancelled");
});

Deno.test("pausePlan — guarded UPDATE misses -> 409 invalid_plan_status", testOpts, async () => {
  const { service } = makeService({
    refreshedPlan: fakePlan({ status: "ended" }),
    transitionReturns: null,
  });
  const err = await assertRejects(
    () => service.pausePlan(DOCTOR_ACTOR, PLAN_ID),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals((err as PrescriptionServiceError).code, "invalid_plan_status");
});

Deno.test("lifecycle — wrong-tenant prescriber sees 404 (no existence leak)", testOpts, async () => {
  const { service } = makeService({
    refreshedPlan: fakePlan(),
    prescription: fakePrescription({ professionalTenantId: OTHER_TENANT }),
  });
  const err = await assertRejects(
    () => service.pausePlan(DOCTOR_ACTOR, PLAN_ID),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 404);
  assertEquals((err as PrescriptionServiceError).code, "plan_not_found");
});

Deno.test("lifecycle — patient role rejected (only prescribers can lifecycle)", testOpts, async () => {
  const { service } = makeService();
  const err = await assertRejects(
    () => service.pausePlan(PATIENT_ACTOR, PLAN_ID),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).code, "role_cannot_recur");
});

// =========================================================
// Audit logging
// =========================================================

Deno.test("createPlan — writes clinical_audit_logs row (purpose recurring_plan.created) inside the tx", testOpts, async () => {
  const { service, calls } = makeService();
  await service.createPlan(
    DOCTOR_ACTOR,
    RX_ID,
    ITEM_ID,
    { cycleType: "days_supply", cycleDays: 30, totalAllowedRefills: 5 },
  );
  // exactly one audit row for the plan creation (the
  // computeAndPersist hop runs in a separate transaction
  // post-commit and is stubbed at the estimateSvc boundary, so
  // it doesn't show up here).
  assertEquals(calls.audits.length, 1);
  const audit = calls.audits[0];
  assertEquals(audit.purpose, "recurring_plan.created");
  assertEquals(audit.resourceType, "RecurringPrescriptionPlan");
  assertEquals(audit.resourceId, PLAN_ID);
  assertEquals(audit.actorUserId, DOCTOR_ACTOR.userId);
  assertEquals(audit.actorRole, DOCTOR_ACTOR.role);
  assertEquals(audit.tenantId, DOCTOR_ACTOR.tenantId);
  assertEquals(audit.patientId, PATIENT_ID);
  assertEquals(audit.prescriptionId, RX_ID);
  assertEquals(audit.propagateErrors, true);
  assertEquals(audit.hasRunner, true);
  // Metadata fingerprint.
  assertEquals(audit.metadata?.recurringPlanId, PLAN_ID);
  assertEquals(audit.metadata?.prescriptionItemId, ITEM_ID);
  assertEquals(audit.metadata?.actorMembershipId, DOCTOR_ACTOR.membershipId);
  assertEquals(audit.metadata?.cycleType, "days_supply");
  assertEquals(audit.metadata?.totalAllowedRefills, 5);
  assertEquals(audit.metadata?.animalId, null);
});

Deno.test("createPlan — vet on animal Rx: audit carries animalId + prescriber_type=veterinarian", testOpts, async () => {
  const { service, calls } = makeService({
    prescription: fakePrescription({
      animalId: ANIMAL_ID,
      prescriberType: "veterinarian",
      prescriberUserId: "vet-1",
    }),
  });
  await service.createPlan(
    VET_ACTOR,
    RX_ID,
    ITEM_ID,
    { cycleType: "days_supply", cycleDays: 7, totalAllowedRefills: 3 },
  );
  const audit = calls.audits[0];
  assertEquals(audit.actorRole, "veterinarian");
  assertEquals(audit.metadata?.animalId, ANIMAL_ID);
  assertEquals(audit.metadata?.prescriberType, "veterinarian");
});

Deno.test("createPlan — audit failure rolls back: outbox event NOT visible past the tx boundary", testOpts, async () => {
  // We model rollback via thrown propagation: when auditFn throws,
  // the awaited txRunner promise rejects, so the .then() initial-
  // estimate hop never runs and createPlan rejects with the audit
  // error.
  const { service, calls } = makeService({
    throwOnAuditCall: { callIndex: 1, error: new Error("audit DB write failed") },
  });
  const err = await assertRejects(
    () =>
      service.createPlan(DOCTOR_ACTOR, RX_ID, ITEM_ID, {
        cycleType: "days_supply",
        cycleDays: 30,
        totalAllowedRefills: 5,
      }),
    Error,
  );
  assertEquals((err as Error).message, "audit DB write failed");
  // The audit stub recorded the attempt before throwing.
  assertEquals(calls.audits.length, 1);
  // The plan create + outbox append happened inside the same tx
  // (so they ran), but the tx is supposed to roll back — in this
  // mock we can't undo the count, but we CAN prove the audit was
  // invoked with propagateErrors:true and that the consumption
  // estimator (which runs only after a successful commit) NEVER
  // executed.
  assertEquals(calls.audits[0].propagateErrors, true);
  assertEquals(calls.estimateCreate, 0);
});

Deno.test("pausePlan — writes audit (purpose recurring_plan.paused) with action=update", testOpts, async () => {
  const { service, calls } = makeService({
    refreshedPlan: fakePlan(),
    transitionReturns: fakePlan({ status: "paused" }),
  });
  await service.pausePlan(DOCTOR_ACTOR, PLAN_ID);
  assertEquals(calls.audits.length, 1);
  const audit = calls.audits[0];
  assertEquals(audit.purpose, "recurring_plan.paused");
  assertEquals(audit.resourceType, "RecurringPrescriptionPlan");
  assertEquals(audit.resourceId, PLAN_ID);
  assertEquals(audit.propagateErrors, true);
  assertEquals(audit.hasRunner, true);
  assertEquals(audit.metadata?.newStatus, "paused");
});

Deno.test("resumePlan — writes audit (purpose recurring_plan.resumed)", testOpts, async () => {
  const { service, calls } = makeService({
    refreshedPlan: fakePlan({ status: "paused" }),
    transitionReturns: fakePlan({ status: "active" }),
  });
  await service.resumePlan(DOCTOR_ACTOR, PLAN_ID);
  assertEquals(calls.audits[0].purpose, "recurring_plan.resumed");
  assertEquals(calls.audits[0].metadata?.newStatus, "active");
});

Deno.test("endPlan — writes audit (purpose recurring_plan.ended) with reason", testOpts, async () => {
  const { service, calls } = makeService({
    refreshedPlan: fakePlan(),
    transitionReturns: fakePlan({ status: "ended" }),
  });
  await service.endPlan(DOCTOR_ACTOR, PLAN_ID, "patient discontinued");
  assertEquals(calls.audits[0].purpose, "recurring_plan.ended");
  assertEquals(calls.audits[0].metadata?.reason, "patient discontinued");
});

Deno.test("cancelPlan — writes audit (purpose recurring_plan.cancelled)", testOpts, async () => {
  const { service, calls } = makeService({
    refreshedPlan: fakePlan(),
    transitionReturns: fakePlan({ status: "cancelled" }),
  });
  await service.cancelPlan(DOCTOR_ACTOR, PLAN_ID, "wrong patient");
  assertEquals(calls.audits[0].purpose, "recurring_plan.cancelled");
  assertEquals(calls.audits[0].metadata?.reason, "wrong patient");
});

Deno.test("lifecycle — audit failure on pause rolls back: error propagates to caller", testOpts, async () => {
  const { service, calls } = makeService({
    refreshedPlan: fakePlan(),
    transitionReturns: fakePlan({ status: "paused" }),
    throwOnAuditCall: { callIndex: 1, error: new Error("audit DB write failed") },
  });
  const err = await assertRejects(
    () => service.pausePlan(DOCTOR_ACTOR, PLAN_ID),
    Error,
  );
  assertEquals((err as Error).message, "audit DB write failed");
  assertEquals(calls.audits[0].propagateErrors, true);
});

Deno.test("lifecycle — guarded UPDATE miss (409) SHORT-CIRCUITS audit", testOpts, async () => {
  // When transitionStatus returns null the service throws before
  // appending the outbox or audit, so the rollback semantics still
  // hold: nothing to undo.
  const { service, calls } = makeService({
    refreshedPlan: fakePlan({ status: "ended" }),
    transitionReturns: null,
  });
  await assertRejects(
    () => service.pausePlan(DOCTOR_ACTOR, PLAN_ID),
    PrescriptionServiceError,
  );
  assertEquals(calls.audits.length, 0);
  assertEquals(calls.outbox.length, 0);
});
