/**
 * Secured refill on approve — flag + policy integration with RefillApprovalService.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { RefillApprovalService } from "../../../backend/modules/prescriptions/services/refillApprovalService.ts";
import type {
  Prescription,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT = "11111111-1111-4111-8111-111111111111";
const PHARMACY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REQUEST_ID = "33333333-3333-4333-8333-333333333333";
const PLAN_ID = "44444444-4444-4444-8444-444444444444";
const RX_ID = "55555555-5555-4555-8555-555555555555";
const ITEM_ID = "66666666-6666-4666-8666-666666666666";
const PATIENT_ID = "77777777-7777-4777-8777-777777777777";
const ARTIFACT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

const DOCTOR: PrescriptionActor = {
  userId: "doc-1",
  role: "doctor",
  tenantId: TENANT,
  membershipId: "mem-doc-1",
};
function baseRequest(): RefillRequest {
  return {
    id: REQUEST_ID,
    recurringPlanId: PLAN_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
    triggeredBy: "patient",
    status: "pending_doctor_approval",
    reviewStatus: "pending_review",
    reviewNote: null,
    reviewedByUserId: null,
    reviewedByMembershipId: null,
    reviewedAt: null,
    followUpRequestedAt: null,
    manualReviewRequiredAt: null,
    pharmacyTenantId: PHARMACY,
    resultingOrderId: null,
    doctorDecisionUserId: null,
    doctorDecisionAt: null,
    doctorRejectionReason: null,
    securedArtifactId: null,
    createdAt: "2026-05-14T00:00:00.000Z",
    updatedAt: "2026-05-14T00:00:00.000Z",
  } as RefillRequest;
}

function basePlan(
  overrides: Partial<RecurringPrescriptionPlan> = {},
): RecurringPrescriptionPlan {
  return {
    id: PLAN_ID,
    prescriptionId: RX_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
    cycleType: "days_supply",
    cycleDays: 30,
    totalAllowedRefills: 3,
    refillsUsed: 0,
    startDate: "2026-05-13",
    endDate: null,
    nextEligibleRefillDate: null,
    status: "active",
    requiresDoctorApprovalEachTime: true,
    securedRefillMode: "inherit",
    notes: null,
    createdAt: "2026-05-13T08:00:00.000Z",
    updatedAt: "2026-05-13T08:00:00.000Z",
    ...overrides,
  } as RecurringPrescriptionPlan;
}

function baseRx(): Prescription {
  return {
    id: RX_ID,
    patientId: PATIENT_ID,
    professionalTenantId: TENANT,
    status: "signed",
    prescriptionSecurityLevel: "mediloop_secured",
  } as Prescription;
}

Deno.test({
  name: "securedRefillApproval: flag on + inherit + source mints artifact",
  ...testOpts,
}, async () => {
  const prev = Deno.env.get("MEDILOOP_SECURED_REFILL_ON_APPROVE");
  Deno.env.set("MEDILOOP_SECURED_REFILL_ON_APPROVE", "1");

  let mintCalled = false;
  const approved = baseRequest();
  const sent = { ...approved, status: "sent_to_pharmacy" as const, securedArtifactId: ARTIFACT_ID };

  const service = new RefillApprovalService(
    {
      findById: async () => approved,
      markApproved: async () => ({ ...approved, status: "approved" }),
      setSecuredArtifactId: async () => ({
        ...approved,
        status: "approved",
        securedArtifactId: ARTIFACT_ID,
      }),
      markSentToPharmacy: async () => sent,
    } as never,
    {
      findById: async () => basePlan(),
      bumpRefillsUsed: async () => basePlan({ refillsUsed: 1 }),
    } as never,
    { findById: async () => baseRx() } as never,
    {} as never,
    {} as never,
    new (class {
      appendEvent = async () => {};
    })() as never,
    async <T>(fn: (r: QueryRunner) => Promise<T>) =>
      await fn({ query: async () => ({ rows: [{ id: "inbox-1" }] }) } as never),
    {
      hasSourceSecuredArtifact: async () => true,
      mintOnRefillApproval: async () => {
        mintCalled = true;
        return { artifactId: ARTIFACT_ID };
      },
    } as never,
    async () => {},
  );

  try {
    const result = await service.approveRequest(DOCTOR, REQUEST_ID, {});
    assert(mintCalled);
    assertEquals(result.securedArtifactId, ARTIFACT_ID);
    assertEquals(result.securedRefillMinted, true);
  } finally {
    if (prev === undefined) Deno.env.delete("MEDILOOP_SECURED_REFILL_ON_APPROVE");
    else Deno.env.set("MEDILOOP_SECURED_REFILL_ON_APPROVE", prev);
  }
});

Deno.test({
  name: "securedRefillApproval: flag off does not mint",
  ...testOpts,
}, async () => {
  const prev = Deno.env.get("MEDILOOP_SECURED_REFILL_ON_APPROVE");
  Deno.env.delete("MEDILOOP_SECURED_REFILL_ON_APPROVE");

  let mintCalled = false;
  const approved = baseRequest();

  const service = new RefillApprovalService(
    {
      findById: async () => approved,
      markApproved: async () => ({ ...approved, status: "approved" }),
      markSentToPharmacy: async () => ({ ...approved, status: "sent_to_pharmacy" }),
    } as never,
    {
      findById: async () => basePlan(),
      bumpRefillsUsed: async () => basePlan({ refillsUsed: 1 }),
    } as never,
    { findById: async () => baseRx() } as never,
    {} as never,
    {} as never,
    new (class {
      appendEvent = async () => {};
    })() as never,
    async <T>(fn: (r: QueryRunner) => Promise<T>) =>
      await fn({ query: async () => ({ rows: [{ id: "inbox-1" }] }) } as never),
    {
      hasSourceSecuredArtifact: async () => true,
      mintOnRefillApproval: async () => {
        mintCalled = true;
        return { artifactId: ARTIFACT_ID };
      },
    } as never,
    async () => {},
  );

  try {
    const result = await service.approveRequest(DOCTOR, REQUEST_ID, {});
    assertEquals(mintCalled, false);
    assertEquals(result.securedRefillMinted, false);
  } finally {
    if (prev === undefined) Deno.env.delete("MEDILOOP_SECURED_REFILL_ON_APPROVE");
    else Deno.env.set("MEDILOOP_SECURED_REFILL_ON_APPROVE", prev);
  }
});
