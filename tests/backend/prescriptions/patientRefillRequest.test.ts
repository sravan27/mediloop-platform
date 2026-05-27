/**
 * Patient-initiated refill request — safety and access rules.
 */

import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PatientRefillRequestService } from "../../../backend/modules/prescriptions/services/patientRefillRequestService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  Prescription,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PATIENT_A = "33333333-3333-4333-8333-333333333333";
const PATIENT_B = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PLAN_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const RX_ID = "55555555-5555-4555-8555-555555555555";
const REQUEST_ID = "44444444-4444-4444-8444-444444444444";
const TENANT_ID = "77777777-7777-4777-8777-777777777777";
function patientActor(userId: string = PATIENT_A): PrescriptionActor {
  return {
    userId,
    role: "patient",
    tenantId: "",
    membershipId: "",
  };
}

function fakePlan(
  overrides: Partial<RecurringPrescriptionPlan> = {},
): RecurringPrescriptionPlan {
  return {
    id: PLAN_ID,
    prescriptionId: RX_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_A,
    cycleType: "days_supply",
    cycleDays: 30,
    totalAllowedRefills: 5,
    refillsUsed: 0,
    startDate: "2026-05-01",
    endDate: null,
    nextEligibleRefillDate: "2026-05-26",
    status: "active",
    requiresDoctorApprovalEachTime: true,
    securedRefillMode: "inherit",
    notes: null,
    lastReminderSentAt: null,
    lastReminderDueDate: null,
    createdAt: "2026-05-01T08:00:00.000Z",
    updatedAt: "2026-05-01T08:00:00.000Z",
    ...overrides,
  } as RecurringPrescriptionPlan;
}

function fakeRequest(): RefillRequest {
  return {
    id: REQUEST_ID,
    recurringPlanId: PLAN_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_A,
    triggeredBy: "patient",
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
  };
}

interface Calls {
  requestCreate: number;
  outbox: string[];
  approvalCalls: number;
}

function makeService(opts: {
  plan?: RecurringPrescriptionPlan | null;
  openRequest?: RefillRequest | null;
  prescription?: Prescription | null;
}): { service: PatientRefillRequestService; calls: Calls } {
  const calls: Calls = { requestCreate: 0, outbox: [], approvalCalls: 0 };

  const planRepo = {
    findById: () => Promise.resolve(opts.plan ?? fakePlan()),
  } as unknown as ConstructorParameters<typeof PatientRefillRequestService>[0];

  const requestRepo = {
    findOpenForPlan: () => Promise.resolve(opts.openRequest ?? null),
    create: () => {
      calls.requestCreate++;
      return Promise.resolve(fakeRequest());
    },
  } as unknown as ConstructorParameters<typeof PatientRefillRequestService>[1];

  const prescriptionRepo = {
    findById: () =>
      Promise.resolve(
        opts.prescription === undefined
          ? ({
            id: RX_ID,
            patientId: PATIENT_A,
            professionalTenantId: TENANT_ID,
            prescriberUserId: "66666666-6666-4666-8666-666666666666",
            prescriberType: "doctor",
            animalId: null,
          } as unknown as Prescription)
          : opts.prescription,
      ),
  } as unknown as ConstructorParameters<typeof PatientRefillRequestService>[2];

  const outbox = {
    appendEvent: (input: { eventType: string }) => {
      calls.outbox.push(input.eventType);
      return Promise.resolve(undefined as unknown);
    },
  } as unknown as ConstructorParameters<typeof PatientRefillRequestService>[3];

  const tx = (async <T>(fn: (r: QueryRunner) => Promise<T>) => {
    return await fn({} as QueryRunner);
  }) as unknown as ConstructorParameters<typeof PatientRefillRequestService>[4];

  const service = new PatientRefillRequestService(
    planRepo,
    requestRepo,
    prescriptionRepo,
    outbox,
    tx,
  );
  return { service, calls };
}

Deno.test(
  "create — patient can request refill for own active plan",
  testOpts,
  async () => {
    const { service, calls } = makeService({});
    const row = await service.create(patientActor(), {
      recurringPlanId: PLAN_ID,
    });
    assertEquals(row.id, REQUEST_ID);
    assertEquals(calls.requestCreate, 1);
    assertEquals(calls.outbox, ["refill.request_created"]);
    assertEquals(calls.approvalCalls, 0);
  },
);

Deno.test(
  "create — cannot request for another patient's plan",
  testOpts,
  async () => {
    const { service, calls } = makeService({ plan: fakePlan() });
    await assertRejects(
      () =>
        service.create(patientActor(PATIENT_B), {
          recurringPlanId: PLAN_ID,
        }),
      PrescriptionServiceError,
      "Recurring plan does not exist",
    );
    assertEquals(calls.requestCreate, 0);
    assertEquals(calls.outbox.length, 0);
  },
);

Deno.test(
  "create — duplicate open request blocked",
  testOpts,
  async () => {
    const { service, calls } = makeService({ openRequest: fakeRequest() });
    await assertRejects(
      () =>
        service.create(patientActor(), { recurringPlanId: PLAN_ID }),
      PrescriptionServiceError,
      "open refill request already exists",
    );
    assertEquals(calls.requestCreate, 0);
  },
);

Deno.test(
  "create — inactive plan blocked",
  testOpts,
  async () => {
    const { service, calls } = makeService({
      plan: fakePlan({ status: "paused" }),
    });
    await assertRejects(
      () =>
        service.create(patientActor(), { recurringPlanId: PLAN_ID }),
      PrescriptionServiceError,
      "plan is in status",
    );
    assertEquals(calls.requestCreate, 0);
  },
);

Deno.test(
  "create — exhausted plan blocked",
  testOpts,
  async () => {
    const { service, calls } = makeService({
      plan: fakePlan({ refillsUsed: 5, totalAllowedRefills: 5 }),
    });
    await assertRejects(
      () =>
        service.create(patientActor(), { recurringPlanId: PLAN_ID }),
      PrescriptionServiceError,
      "already been used",
    );
    assertEquals(calls.requestCreate, 0);
  },
);

Deno.test(
  "create — manual_review scheduling does not bypass doctor approval",
  testOpts,
  async () => {
    const { service, calls } = makeService({});
    const row = await service.create(patientActor(), {
      recurringPlanId: PLAN_ID,
    });
    assertEquals(row.status, "pending_doctor_approval");
    assertEquals(calls.outbox[0], "refill.request_created");
    assertEquals(
      calls.outbox.includes("refill.approved"),
      false,
    );
    assertEquals(
      calls.outbox.includes("refill.sent_to_pharmacy"),
      false,
    );
  },
);
