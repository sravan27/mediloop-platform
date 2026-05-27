/**
 * Doctor refill review workspace — authorization and clinical holds.
 */

import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { RefillReviewService } from "../../../backend/modules/prescriptions/services/refillReviewService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  Prescription,
  PrescriptionItem,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const REQUEST_ID = "33333333-3333-4333-8333-333333333333";
const PLAN_ID = "44444444-4444-4444-8444-444444444444";
const RX_ID = "55555555-5555-4555-8555-555555555555";
const ITEM_ID = "66666666-6666-4666-8666-666666666666";
const PATIENT_ID = "77777777-7777-4777-8777-777777777777";

const DOCTOR: PrescriptionActor = {
  userId: "doc-1",
  role: "doctor",
  tenantId: TENANT,
  membershipId: "mem-1",
};
function fakeRequest(
  overrides: Partial<RefillRequest> = {},
): RefillRequest {
  return {
    id: REQUEST_ID,
    recurringPlanId: PLAN_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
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
    ...overrides,
  };
}

function fakePlan(): RecurringPrescriptionPlan {
  return {
    id: PLAN_ID,
    prescriptionId: RX_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
    cycleType: "days_supply",
    cycleDays: 30,
    totalAllowedRefills: 5,
    refillsUsed: 1,
    startDate: "2026-05-01",
    endDate: null,
    nextEligibleRefillDate: "2026-05-20",
    status: "active",
    requiresDoctorApprovalEachTime: true,
    securedRefillMode: "inherit",
    notes: null,
    lastReminderSentAt: null,
    lastReminderDueDate: null,
    createdAt: "2026-05-01T08:00:00.000Z",
    updatedAt: "2026-05-01T08:00:00.000Z",
  } as RecurringPrescriptionPlan;
}

function makeService(opts: {
  request?: RefillRequest | null;
  tenantId?: string;
  prescriberType?: "doctor" | "veterinarian";
  audits?: Array<{ purpose: string }>;
  followUpCalls?: number;
  manualCalls?: number;
}) {
  const audits: Array<{ purpose: string }> = opts.audits ?? [];
  let stored = opts.request === undefined ? fakeRequest() : opts.request;
  const followUpCalls = { n: opts.followUpCalls ?? 0 };
  const manualCalls = { n: opts.manualCalls ?? 0 };

  const requestRepo = {
    findById: () => Promise.resolve(stored),
    listForPrescribingTenant: () =>
      Promise.resolve(stored ? [stored] : []),
    findOpenForPlan: () => Promise.resolve(stored),
    listByPlan: () => Promise.resolve([]),
    markFollowUpRequested: (input: {
      requestId: string;
      note?: string | null;
    }) => {
      followUpCalls.n++;
      stored = fakeRequest({
        reviewStatus: "follow_up_requested",
        followUpRequestedAt: "2026-05-15T10:00:00.000Z",
        reviewNote: input.note ?? null,
        reviewedByUserId: DOCTOR.userId,
        reviewedAt: "2026-05-15T10:00:00.000Z",
      });
      return Promise.resolve(stored);
    },
    markManualReviewRequired: (input: {
      requestId: string;
      note?: string | null;
    }) => {
      manualCalls.n++;
      stored = fakeRequest({
        reviewStatus: "manual_review_required",
        manualReviewRequiredAt: "2026-05-15T11:00:00.000Z",
        reviewNote: input.note ?? null,
        reviewedByUserId: DOCTOR.userId,
        reviewedAt: "2026-05-15T11:00:00.000Z",
      });
      return Promise.resolve(stored);
    },
    updateReviewNote: () => Promise.resolve(stored),
  };

  const planRepo = {
    findById: () => Promise.resolve(fakePlan()),
  };

  const prescriptionRepo = {
    findById: () =>
      Promise.resolve({
        id: RX_ID,
        patientId: PATIENT_ID,
        animalId: null,
        prescriberType: opts.prescriberType ?? "doctor",
        professionalTenantId: opts.tenantId ?? TENANT,
        signedAt: "2026-05-01T10:00:00.000Z",
      } as unknown as Prescription),
    findItemById: () =>
      Promise.resolve({
        id: ITEM_ID,
        prescriptionId: RX_ID,
        medicationName: "Amoxicillin 500mg",
        medicationCode: "AMX500",
        medicationCodeSystem: "local",
        prescribedQuantity: 30,
        unit: "tablet",
        structuredDosage: null,
        doseAmount: 1,
        doseUnit: "tablet",
        frequencyPerDay: 2,
        durationDays: 15,
        route: "oral",
        instructions: "After meals",
        boxSize: 30,
      } as unknown as PrescriptionItem),
  };

  const auditFn = (input: { purpose: string }) => {
    audits.push({ purpose: input.purpose });
    return Promise.resolve();
  };

  const adherenceRepo = {
    latestForPlan: () => Promise.resolve(null),
  };

  const outbox = { appendEvent: () => Promise.resolve({ id: "evt-1" }) };

  const service = new RefillReviewService(
    requestRepo as never,
    planRepo as never,
    prescriptionRepo as never,
    adherenceRepo as never,
    auditFn as never,
    outbox as never,
  );
  return {
    service,
    audits,
    followUpCalls,
    manualCalls,
    get stored(): RefillRequest {
      return stored!;
    },
  };
}

Deno.test(
  "getReviewContext — wrong tenant returns not found",
  testOpts,
  async () => {
    const { service } = makeService({ tenantId: OTHER_TENANT });
    await assertRejects(
      () => service.getReviewContext(DOCTOR, REQUEST_ID),
      PrescriptionServiceError,
      "does not exist",
    );
  },
);

Deno.test(
  "requestFollowUp — persists review state and audits",
  testOpts,
  async () => {
    const { service, audits, followUpCalls } = makeService({});
    const result = await service.requestFollowUp(DOCTOR, REQUEST_ID, {
      note: "Call patient",
    });
    assertEquals(result.followUpRequested, true);
    assertEquals(followUpCalls.n, 1);
    assertEquals(result.request.reviewStatus, "follow_up_requested");
    assertEquals(result.request.reviewNote, "Call patient");
    assertEquals(result.request.status, "pending_doctor_approval");
    assertEquals(audits.length, 1);
    assertEquals(audits[0].purpose, "refill.follow_up_requested");
  },
);

Deno.test(
  "requestFollowUp — rejected on non-pending request",
  testOpts,
  async () => {
    const { service } = makeService({
      request: fakeRequest({ status: "rejected" }),
    });
    await assertRejects(
      () => service.requestFollowUp(DOCTOR, REQUEST_ID),
      PrescriptionServiceError,
      "pending review",
    );
  },
);

Deno.test(
  "flagManualReview — persists without auto-approval",
  testOpts,
  async () => {
    const { service, audits, manualCalls } = makeService({});
    const result = await service.flagManualReview(DOCTOR, REQUEST_ID, {
      note: "Check labs",
    });
    assertEquals(result.manualReviewFlagged, true);
    assertEquals(manualCalls.n, 1);
    assertEquals(result.request.reviewStatus, "manual_review_required");
    assertEquals(result.request.status, "pending_doctor_approval");
    assertEquals(audits[0].purpose, "refill.manual_review_flagged");
    const ctx = await service.getReviewContext(DOCTOR, REQUEST_ID);
    assertEquals(ctx.clinicalHolds.manualReviewFlagged, true);
    assertEquals(ctx.clinicalHolds.reviewNote, "Check labs");
  },
);

Deno.test(
  "requestFollowUp — idempotent when already follow_up_requested",
  testOpts,
  async () => {
    const { service, followUpCalls } = makeService({
      request: fakeRequest({
        reviewStatus: "follow_up_requested",
        followUpRequestedAt: "2026-05-14T12:00:00.000Z",
      }),
    });
    await service.requestFollowUp(DOCTOR, REQUEST_ID);
    assertEquals(followUpCalls.n, 1);
  },
);

Deno.test(
  "listReviewQueue — followUpOnly filter uses persisted review_status",
  testOpts,
  async () => {
    const { service } = makeService({
      request: fakeRequest({ reviewStatus: "follow_up_requested" }),
    });
    const items = await service.listReviewQueue(DOCTOR, {
      followUpOnly: true,
    });
    assertEquals(items.length, 1);
    assertEquals(items[0].flags.followUpRequested, true);
  },
);

Deno.test(
  "listReviewQueue — returns enriched pending item",
  testOpts,
  async () => {
    const { service } = makeService({});
    const items = await service.listReviewQueue(DOCTOR, {
      status: "pending_doctor_approval",
    });
    assertEquals(items.length, 1);
    assertEquals(items[0].medicationName, "Amoxicillin 500mg");
    assertEquals(items[0].flags.duplicateProtectionActive, true);
  },
);

const PHARMACIST: PrescriptionActor = {
  userId: "ph-1",
  role: "pharmacist",
  tenantId: TENANT,
  membershipId: "mem-ph",
};

Deno.test(
  "requestFollowUp — pharmacist role rejected",
  testOpts,
  async () => {
    const { service } = makeService({});
    await assertRejects(
      () => service.requestFollowUp(PHARMACIST, REQUEST_ID),
      PrescriptionServiceError,
      "prescribing doctor",
    );
  },
);

Deno.test(
  "flagManualReview — patient role rejected",
  testOpts,
  async () => {
    const { service } = makeService({});
    const patient: PrescriptionActor = {
      userId: "pat-1",
      role: "patient",
      tenantId: "",
      membershipId: "",
    };
    await assertRejects(
      () => service.flagManualReview(patient, REQUEST_ID),
      PrescriptionServiceError,
      "prescribing doctor",
    );
  },
);
