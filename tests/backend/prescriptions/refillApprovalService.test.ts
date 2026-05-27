/**
 * Phase 2 PR 9 — unit tests for RefillApprovalService.
 *
 * Choice A4: approval routes the refill back into the existing
 * pharmacy flow via `pharmacy_prescription_inbox` (with
 * refill_request_id linked). No direct draft order — refills go
 * through the same preparation / payment / packaging / delivery
 * pipeline as the first dispense.
 *
 * Coverage:
 *   - approveRequest happy path (human + doctor): pharmacy resolved
 *     from body override; inbox row inserted; plan bumped;
 *     refill.approved + refill.sent_to_pharmacy emitted.
 *   - approveRequest happy path (animal + vet): same flow.
 *   - approval auto-ends plan at cap (refills_used === total) and
 *     emits recurring_plan.ended.
 *   - pharmacy resolution priority: body > request > patient profile.
 *   - no pharmacy anywhere -> 400 missing_pharmacy_tenant_id.
 *   - request already approved -> 409 invalid_request_status.
 *   - plan no longer active -> 409 plan_not_active.
 *   - wrong tenant prescriber -> 404 (no leak).
 *   - doctor on animal Rx -> 403; vet on human Rx -> 403.
 *   - patient / pharmacist roles rejected -> 403 role_cannot_decide_refill.
 *   - rejectRequest happy path -> refill.rejected, plan untouched.
 *   - rejectRequest missing reason -> 400.
 *   - inbox unique-violation -> 409 inbox_row_exists.
 */

import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { RefillApprovalService } from "../../../backend/modules/prescriptions/services/refillApprovalService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  Prescription,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const PHARMACY_TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PROFILE_PHARMACY = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REQUEST_ID = "33333333-3333-4333-8333-333333333333";
const PLAN_ID = "44444444-4444-4444-8444-444444444444";
const RX_ID = "55555555-5555-4555-8555-555555555555";
const ITEM_ID = "66666666-6666-4666-8666-666666666666";
const PATIENT_ID = "77777777-7777-4777-8777-777777777777";
const ANIMAL_ID = "88888888-8888-4888-8888-888888888888";
const INBOX_ID = "99999999-9999-4999-8999-999999999999";

const DOCTOR: PrescriptionActor = {
  userId: "doc-1",
  role: "doctor",
  tenantId: TENANT,
  membershipId: "mem-doc-1",
};
const VET: PrescriptionActor = {
  userId: "vet-1",
  role: "veterinarian",
  tenantId: TENANT,
  membershipId: "mem-vet-1",
};
const PATIENT: PrescriptionActor = {
  userId: "pat-1",
  role: "patient",
  tenantId: TENANT,
  membershipId: "mem-pat-1",
};
const PHARMACIST: PrescriptionActor = {
  userId: "ph-1",
  role: "pharmacist",
  tenantId: TENANT,
  membershipId: "mem-ph-1",
};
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
    notes: null,
    lastReminderSentAt: null,
    lastReminderDueDate: null,
    createdAt: "2026-05-13T08:00:00.000Z",
    updatedAt: "2026-05-13T08:00:00.000Z",
    ...overrides,
  } as RecurringPrescriptionPlan;
}

function fakePrescription(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: RX_ID,
    countryCode: "FR",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: "doc-1",
    professionalTenantId: TENANT,
    createdByMembershipId: "mem-doc-1",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "recurring",
    status: "signed",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    clinicalContext: null,
    officialPrescriptionId: null,
    officialPrescriptionQrPayloadRef: null,
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: "2026-05-13T08:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    prescriptionSecurityLevel: "internal",
    jurisdiction: "FR",
    officialSubmissionStatus: "not_applicable",
    createdAt: "2026-05-13T07:00:00.000Z",
    updatedAt: "2026-05-13T08:00:00.000Z",
    ...overrides,
  } as Prescription;
}

interface Calls {
  requestFindById: number;
  requestMarkApproved: Array<{ pharmacyTenantId: string }>;
  requestMarkRejected: number;
  requestMarkSent: number;
  planFindById: number;
  planBump: number;
  rxFindById: number;
  preferredPharmacyLookup: number;
  inboxInsertSql: number;
  outbox: Array<{ eventType: string }>;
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
  request?: RefillRequest | null;
  plan?: RecurringPrescriptionPlan | null;
  prescription?: Prescription | null;
  /** What `markApproved` returns. Null = guarded miss / concurrent
   *  state change. */
  approvedReturns?: RefillRequest | null;
  rejectedReturns?: RefillRequest | null;
  sentToPharmacyReturns?: RefillRequest | null;
  /** What `bumpRefillsUsed` returns. */
  bumpedPlan?: RecurringPrescriptionPlan | null;
  preferredPharmacyTenantId?: string | null;
  /** Make the inbox-insert query throw. The service catches 23505
   *  and maps to 409 inbox_row_exists. */
  inboxInsertThrows?: Error;
  /** When set, the audit stub throws this error on its Nth call
   *  (1-indexed) to prove rollback semantics. */
  throwOnAuditCall?: { callIndex: number; error: Error };
}): { service: RefillApprovalService; calls: Calls } {
  const calls: Calls = {
    requestFindById: 0,
    requestMarkApproved: [],
    requestMarkRejected: 0,
    requestMarkSent: 0,
    planFindById: 0,
    planBump: 0,
    rxFindById: 0,
    preferredPharmacyLookup: 0,
    inboxInsertSql: 0,
    outbox: [],
    audits: [],
    tx: 0,
  };

  const requestRepo = {
    findById: () => {
      calls.requestFindById++;
      return Promise.resolve(
        opts.request === undefined ? fakeRequest() : opts.request,
      );
    },
    markApproved: (input: {
      requestId: string;
      pharmacyTenantId: string;
    }) => {
      calls.requestMarkApproved.push({
        pharmacyTenantId: input.pharmacyTenantId,
      });
      return Promise.resolve(
        opts.approvedReturns === undefined
          ? fakeRequest({
              status: "approved",
              pharmacyTenantId: input.pharmacyTenantId,
            })
          : opts.approvedReturns,
      );
    },
    markRejected: () => {
      calls.requestMarkRejected++;
      return Promise.resolve(
        opts.rejectedReturns === undefined
          ? fakeRequest({ status: "rejected" })
          : opts.rejectedReturns,
      );
    },
    markSentToPharmacy: () => {
      calls.requestMarkSent++;
      return Promise.resolve(
        opts.sentToPharmacyReturns === undefined
          ? fakeRequest({ status: "sent_to_pharmacy" })
          : opts.sentToPharmacyReturns,
      );
    },
  } as unknown as ConstructorParameters<typeof RefillApprovalService>[0];

  const planRepo = {
    findById: () => {
      calls.planFindById++;
      return Promise.resolve(
        opts.plan === undefined ? fakePlan() : opts.plan,
      );
    },
    bumpRefillsUsed: () => {
      calls.planBump++;
      return Promise.resolve(
        opts.bumpedPlan === undefined
          ? fakePlan({ refillsUsed: 1 })
          : opts.bumpedPlan,
      );
    },
  } as unknown as ConstructorParameters<typeof RefillApprovalService>[1];

  const rxRepo = {
    findById: () => {
      calls.rxFindById++;
      return Promise.resolve(
        opts.prescription === undefined ? fakePrescription() : opts.prescription,
      );
    },
  } as unknown as ConstructorParameters<typeof RefillApprovalService>[2];

  // Inbox: the service uses a private wrapper that does raw SQL.
  // We stub the repository it imports — only the constructor wires
  // `createInboxForRefill`, which calls runner.query, so we hook
  // that via a runner whose .query returns our synthetic row.
  const inboxRepo = {} as ConstructorParameters<typeof RefillApprovalService>[3];

  const userPrefsRepo = {
    findPreferredPharmacyTenantId: () => {
      calls.preferredPharmacyLookup++;
      return Promise.resolve(opts.preferredPharmacyTenantId ?? null);
    },
  } as unknown as ConstructorParameters<typeof RefillApprovalService>[4];

  const outbox = {
    appendEvent: (input: { eventType: string }) => {
      calls.outbox.push({ eventType: input.eventType });
      return Promise.resolve(undefined as unknown);
    },
  } as unknown as ConstructorParameters<typeof RefillApprovalService>[5];

  const fakeRunner = {
    query: (sql: string) => {
      if (sql.includes("INSERT INTO pharmacy_prescription_inbox")) {
        calls.inboxInsertSql++;
        if (opts.inboxInsertThrows) {
          return Promise.reject(opts.inboxInsertThrows);
        }
        return Promise.resolve({ rows: [{ id: INBOX_ID }] });
      }
      return Promise.resolve({ rows: [] });
    },
  } as unknown as QueryRunner;

  const tx = (async <T>(fn: (r: QueryRunner) => Promise<T>) => {
    calls.tx++;
    return await fn(fakeRunner);
  }) as unknown as ConstructorParameters<typeof RefillApprovalService>[6];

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
  }) as unknown as ConstructorParameters<typeof RefillApprovalService>[8];

  const securedMint = {
    hasSourceSecuredArtifact: async () => false,
    mintOnRefillApproval: async () => ({
      artifactId: "00000000-0000-4000-8000-000000000099",
    }),
  } as unknown as ConstructorParameters<typeof RefillApprovalService>[7];

  const service = new RefillApprovalService(
    requestRepo,
    planRepo,
    rxRepo,
    inboxRepo,
    userPrefsRepo,
    outbox,
    tx,
    securedMint,
    auditFn,
  );
  return { service, calls };
}

// =========================================================
// approveRequest — happy paths
// =========================================================

Deno.test("approveRequest — doctor + human Rx: body pharmacy wins, inbox inserted, outbox events emitted", testOpts, async () => {
  const { service, calls } = makeService({});
  const result = await service.approveRequest(DOCTOR, REQUEST_ID, {
    pharmacyTenantId: PHARMACY_TENANT,
  });
  assertEquals(result.pharmacyTenantId, PHARMACY_TENANT);
  assertEquals(result.pharmacyInboxItemId, INBOX_ID);
  assertEquals(calls.requestMarkApproved.length, 1);
  assertEquals(calls.requestMarkApproved[0].pharmacyTenantId, PHARMACY_TENANT);
  assertEquals(calls.inboxInsertSql, 1);
  assertEquals(calls.requestMarkSent, 1);
  assertEquals(calls.planBump, 1);
  // Two events for the non-cap-reached case (no recurring_plan.ended).
  const events = calls.outbox.map((e) => e.eventType);
  assertEquals(events.includes("refill.approved"), true);
  assertEquals(events.includes("refill.sent_to_pharmacy"), true);
  assertEquals(events.includes("recurring_plan.ended"), false);
});

Deno.test("approveRequest — vet + animal Rx: same flow with animal prescription", testOpts, async () => {
  const { service, calls } = makeService({
    prescription: fakePrescription({ animalId: ANIMAL_ID }),
  });
  const result = await service.approveRequest(VET, REQUEST_ID, {
    pharmacyTenantId: PHARMACY_TENANT,
  });
  assert(result.request);
  assertEquals(calls.outbox.some((e) => e.eventType === "refill.approved"), true);
});

// =========================================================
// approveRequest — pharmacy resolution priority
// =========================================================

Deno.test("approveRequest — pharmacy resolution: body > request > patient profile", testOpts, async () => {
  // Request carries a pharmacy, profile has another, body overrides both.
  const { service, calls } = makeService({
    request: fakeRequest({ pharmacyTenantId: "ccccccccc-cccc-4ccc-8ccc-cccccccccccc" }),
    preferredPharmacyTenantId: PROFILE_PHARMACY,
  });
  const result = await service.approveRequest(DOCTOR, REQUEST_ID, {
    pharmacyTenantId: PHARMACY_TENANT,
  });
  assertEquals(result.pharmacyTenantId, PHARMACY_TENANT);
  // Profile fallback should NOT have been consulted.
  assertEquals(calls.preferredPharmacyLookup, 0);
});

Deno.test("approveRequest — no body override: uses request.pharmacyTenantId", testOpts, async () => {
  const { service, calls } = makeService({
    request: fakeRequest({ pharmacyTenantId: PHARMACY_TENANT }),
  });
  const result = await service.approveRequest(DOCTOR, REQUEST_ID, {});
  assertEquals(result.pharmacyTenantId, PHARMACY_TENANT);
  assertEquals(calls.preferredPharmacyLookup, 0);
});

Deno.test("approveRequest — falls through to patient profile preferred pharmacy", testOpts, async () => {
  const { service, calls } = makeService({
    preferredPharmacyTenantId: PROFILE_PHARMACY,
  });
  const result = await service.approveRequest(DOCTOR, REQUEST_ID, {});
  assertEquals(result.pharmacyTenantId, PROFILE_PHARMACY);
  assertEquals(calls.preferredPharmacyLookup, 1);
});

Deno.test("approveRequest — no pharmacy anywhere -> 400 missing_pharmacy_tenant_id", testOpts, async () => {
  const { service } = makeService({});
  const err = await assertRejects(
    () => service.approveRequest(DOCTOR, REQUEST_ID, {}),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 400);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "missing_pharmacy_tenant_id",
  );
});

// =========================================================
// approveRequest — plan ends at cap
// =========================================================

Deno.test("approveRequest — last allowed refill: plan auto-ends + emits recurring_plan.ended", testOpts, async () => {
  // 4 refills used out of 5. This approval makes refillsUsed=5,
  // and the repo's bumpRefillsUsed flips status to 'ended'.
  const { service, calls } = makeService({
    plan: fakePlan({ refillsUsed: 4 }),
    bumpedPlan: fakePlan({ refillsUsed: 5, status: "ended" }),
  });
  const result = await service.approveRequest(DOCTOR, REQUEST_ID, {
    pharmacyTenantId: PHARMACY_TENANT,
  });
  assertEquals(result.plan.status, "ended");
  const events = calls.outbox.map((e) => e.eventType);
  assertEquals(events.includes("recurring_plan.ended"), true);
});

// =========================================================
// approveRequest — state guards
// =========================================================

Deno.test("approveRequest — request already approved -> 409 invalid_request_status", testOpts, async () => {
  const { service } = makeService({
    request: fakeRequest({ status: "approved" }),
  });
  const err = await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 409);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "invalid_request_status",
  );
});

Deno.test("approveRequest — missing request -> 404", testOpts, async () => {
  const { service } = makeService({ request: null });
  const err = await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 404);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "refill_request_not_found",
  );
});

Deno.test("approveRequest — plan not active -> 409 plan_not_active", testOpts, async () => {
  const { service } = makeService({
    plan: fakePlan({ status: "paused" }),
  });
  const err = await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).code, "plan_not_active");
});

Deno.test("approveRequest — plan refills exhausted -> 409", testOpts, async () => {
  const { service } = makeService({
    plan: fakePlan({ refillsUsed: 5, totalAllowedRefills: 5 }),
  });
  const err = await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "plan_refills_exhausted",
  );
});

Deno.test("approveRequest — bumpRefillsUsed misses (concurrent end) -> 409 plan_state_changed", testOpts, async () => {
  const { service } = makeService({
    bumpedPlan: null,
  });
  const err = await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).code, "plan_state_changed");
});

Deno.test("approveRequest — inbox row already exists (23505) -> 409 inbox_row_exists", testOpts, async () => {
  const { service } = makeService({
    inboxInsertThrows: new Error(
      "duplicate key value violates unique constraint (SQLSTATE 23505)",
    ),
  });
  const err = await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).code, "inbox_row_exists");
});

// =========================================================
// approveRequest — role / tenant guards
// =========================================================

Deno.test("approveRequest — wrong tenant prescriber -> 404 (no leak)", testOpts, async () => {
  const { service } = makeService({
    prescription: fakePrescription({ professionalTenantId: OTHER_TENANT }),
  });
  const err = await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 404);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "refill_request_not_found",
  );
});

Deno.test("approveRequest — doctor on animal Rx -> 403 vet_required_for_animal", testOpts, async () => {
  const { service } = makeService({
    prescription: fakePrescription({ animalId: ANIMAL_ID }),
  });
  const err = await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 403);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "vet_required_for_animal",
  );
});

Deno.test("approveRequest — vet on human Rx -> 403 doctor_required_for_human", testOpts, async () => {
  const { service } = makeService({});
  const err = await assertRejects(
    () =>
      service.approveRequest(VET, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "doctor_required_for_human",
  );
});

Deno.test("approveRequest — patient role rejected -> 403 role_cannot_decide_refill", testOpts, async () => {
  const { service } = makeService({});
  const err = await assertRejects(
    () =>
      service.approveRequest(PATIENT, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "role_cannot_decide_refill",
  );
});

Deno.test(
  "approveRequest — still approves when review_status is manual_review_required",
  testOpts,
  async () => {
    const { service, calls } = makeService({
      request: fakeRequest({
        reviewStatus: "manual_review_required",
        manualReviewRequiredAt: "2026-05-15T11:00:00.000Z",
        reviewNote: "Check labs",
      }),
    });
    await service.approveRequest(DOCTOR, REQUEST_ID, {
      pharmacyTenantId: PHARMACY_TENANT,
    });
    assertEquals(calls.requestMarkApproved.length, 1);
  },
);

Deno.test("approveRequest — pharmacist role rejected -> 403", testOpts, async () => {
  const { service } = makeService({});
  const err = await assertRejects(
    () =>
      service.approveRequest(PHARMACIST, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "role_cannot_decide_refill",
  );
});

// =========================================================
// rejectRequest
// =========================================================

Deno.test("rejectRequest — happy path: refill.rejected emitted, plan untouched", testOpts, async () => {
  const { service, calls } = makeService({});
  const result = await service.rejectRequest(DOCTOR, REQUEST_ID, {
    reason: "Dosage needs review",
  });
  assertEquals(result.request.status, "rejected");
  assertEquals(calls.requestMarkRejected, 1);
  assertEquals(calls.planBump, 0); // plan NOT mutated
  assertEquals(calls.outbox.length, 1);
  assertEquals(calls.outbox[0].eventType, "refill.rejected");
});

Deno.test("rejectRequest — missing reason -> 400 missing_rejection_reason", testOpts, async () => {
  const { service } = makeService({});
  const err = await assertRejects(
    () => service.rejectRequest(DOCTOR, REQUEST_ID, { reason: "" }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 400);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "missing_rejection_reason",
  );
});

Deno.test("rejectRequest — already decided -> 409 invalid_request_status", testOpts, async () => {
  const { service } = makeService({
    request: fakeRequest({ status: "rejected" }),
  });
  const err = await assertRejects(
    () => service.rejectRequest(DOCTOR, REQUEST_ID, { reason: "n/a" }),
    PrescriptionServiceError,
  );
  assertEquals(
    (err as PrescriptionServiceError).code,
    "invalid_request_status",
  );
});

Deno.test("rejectRequest — vet on animal Rx works", testOpts, async () => {
  const { service, calls } = makeService({
    prescription: fakePrescription({ animalId: ANIMAL_ID }),
  });
  await service.rejectRequest(VET, REQUEST_ID, { reason: "Wrong dose" });
  assertEquals(calls.outbox[0].eventType, "refill.rejected");
});

Deno.test("rejectRequest — wrong tenant -> 404 (no leak)", testOpts, async () => {
  const { service } = makeService({
    prescription: fakePrescription({ professionalTenantId: OTHER_TENANT }),
  });
  const err = await assertRejects(
    () => service.rejectRequest(DOCTOR, REQUEST_ID, { reason: "n/a" }),
    PrescriptionServiceError,
  );
  assertEquals((err as PrescriptionServiceError).status, 404);
  assertEquals(
    (err as PrescriptionServiceError).code,
    "refill_request_not_found",
  );
});

// =========================================================
// Audit logging
// =========================================================

Deno.test("approveRequest — writes clinical_audit_logs row (purpose refill.approved) inside the tx", testOpts, async () => {
  const { service, calls } = makeService({});
  await service.approveRequest(DOCTOR, REQUEST_ID, {
    pharmacyTenantId: PHARMACY_TENANT,
  });
  assertEquals(calls.audits.length, 1);
  const audit = calls.audits[0];
  assertEquals(audit.purpose, "refill.approved");
  assertEquals(audit.resourceType, "RefillRequest");
  assertEquals(audit.resourceId, REQUEST_ID);
  assertEquals(audit.actorUserId, DOCTOR.userId);
  assertEquals(audit.actorRole, DOCTOR.role);
  assertEquals(audit.tenantId, DOCTOR.tenantId);
  assertEquals(audit.patientId, PATIENT_ID);
  assertEquals(audit.prescriptionId, RX_ID);
  assertEquals(audit.propagateErrors, true);
  assertEquals(audit.hasRunner, true);
  assertEquals(audit.metadata?.refillRequestId, REQUEST_ID);
  assertEquals(audit.metadata?.recurringPlanId, PLAN_ID);
  assertEquals(audit.metadata?.prescriptionItemId, ITEM_ID);
  assertEquals(audit.metadata?.pharmacyTenantId, PHARMACY_TENANT);
  assertEquals(audit.metadata?.pharmacyInboxItemId, INBOX_ID);
  assertEquals(audit.metadata?.actorMembershipId, DOCTOR.membershipId);
  assertEquals(audit.metadata?.planEndedNow, false);
});

Deno.test("approveRequest — audit captures plan-end-on-cap flag", testOpts, async () => {
  const { service, calls } = makeService({
    plan: fakePlan({ refillsUsed: 4 }),
    bumpedPlan: fakePlan({ refillsUsed: 5, status: "ended" }),
  });
  await service.approveRequest(DOCTOR, REQUEST_ID, {
    pharmacyTenantId: PHARMACY_TENANT,
  });
  assertEquals(calls.audits[0].metadata?.planEndedNow, true);
  assertEquals(calls.audits[0].metadata?.planRefillsRemaining, 0);
});

Deno.test("approveRequest — vet + animal: audit carries vet role", testOpts, async () => {
  const { service, calls } = makeService({
    prescription: fakePrescription({ animalId: ANIMAL_ID }),
  });
  await service.approveRequest(VET, REQUEST_ID, {
    pharmacyTenantId: PHARMACY_TENANT,
  });
  assertEquals(calls.audits[0].actorRole, "veterinarian");
});

Deno.test("approveRequest — audit failure rolls back: error propagates to caller", testOpts, async () => {
  const { service, calls } = makeService({
    throwOnAuditCall: {
      callIndex: 1,
      error: new Error("audit DB write failed"),
    },
  });
  const err = await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    Error,
  );
  assertEquals((err as Error).message, "audit DB write failed");
  assertEquals(calls.audits.length, 1);
  assertEquals(calls.audits[0].propagateErrors, true);
});

Deno.test("approveRequest — guarded miss (markApproved -> null) SHORT-CIRCUITS audit", testOpts, async () => {
  // If the approval guarded UPDATE doesn't match, we throw 409
  // before reaching the audit call. The audit ledger must NOT
  // capture a phantom "approved" event in that case.
  const { service, calls } = makeService({
    approvedReturns: null,
  });
  await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals(calls.audits.length, 0);
});

Deno.test("approveRequest — inbox 23505 SHORT-CIRCUITS audit (inbox_row_exists)", testOpts, async () => {
  const { service, calls } = makeService({
    inboxInsertThrows: new Error(
      "duplicate key value violates unique constraint (SQLSTATE 23505)",
    ),
  });
  await assertRejects(
    () =>
      service.approveRequest(DOCTOR, REQUEST_ID, {
        pharmacyTenantId: PHARMACY_TENANT,
      }),
    PrescriptionServiceError,
  );
  assertEquals(calls.audits.length, 0);
});

Deno.test("rejectRequest — writes clinical_audit_logs row (purpose refill.rejected)", testOpts, async () => {
  const { service, calls } = makeService({});
  await service.rejectRequest(DOCTOR, REQUEST_ID, {
    reason: "Dosage needs review",
  });
  assertEquals(calls.audits.length, 1);
  const audit = calls.audits[0];
  assertEquals(audit.purpose, "refill.rejected");
  assertEquals(audit.resourceType, "RefillRequest");
  assertEquals(audit.resourceId, REQUEST_ID);
  assertEquals(audit.actorUserId, DOCTOR.userId);
  assertEquals(audit.tenantId, DOCTOR.tenantId);
  assertEquals(audit.patientId, PATIENT_ID);
  assertEquals(audit.prescriptionId, RX_ID);
  assertEquals(audit.propagateErrors, true);
  assertEquals(audit.hasRunner, true);
  assertEquals(audit.metadata?.refillRequestId, REQUEST_ID);
  assertEquals(audit.metadata?.recurringPlanId, PLAN_ID);
  assertEquals(audit.metadata?.actorMembershipId, DOCTOR.membershipId);
  assertEquals(audit.metadata?.reason, "Dosage needs review");
});

Deno.test("rejectRequest — audit failure rolls back: error propagates", testOpts, async () => {
  const { service, calls } = makeService({
    throwOnAuditCall: {
      callIndex: 1,
      error: new Error("audit DB write failed"),
    },
  });
  const err = await assertRejects(
    () => service.rejectRequest(DOCTOR, REQUEST_ID, { reason: "n/a" }),
    Error,
  );
  assertEquals((err as Error).message, "audit DB write failed");
  assertEquals(calls.audits.length, 1);
  assertEquals(calls.audits[0].propagateErrors, true);
});

Deno.test("rejectRequest — guarded miss (markRejected -> null) SHORT-CIRCUITS audit", testOpts, async () => {
  const { service, calls } = makeService({
    rejectedReturns: null,
  });
  await assertRejects(
    () => service.rejectRequest(DOCTOR, REQUEST_ID, { reason: "n/a" }),
    PrescriptionServiceError,
  );
  assertEquals(calls.audits.length, 0);
});
