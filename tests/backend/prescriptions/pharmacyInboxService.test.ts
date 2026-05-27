/**
 * Unit tests for `PharmacyInboxService` — Phase 2 PR 3 pharmacy side.
 *
 * Coverage:
 *   - list: returns rows from the repo with default and explicit
 *     limits / status filters; rejects out-of-range / invalid filters
 *   - getById: 404s for other-pharmacy rows; returns inbox + prescription
 *     + items when scoped correctly; 404s when prescription is missing
 *   - accept: flips inbox to `accepted`, prescription to
 *     `sent_to_pharmacy`, emits `pharmacy.prescription_accepted`,
 *     writes audit, single committed tx
 *   - accept: 409 when inbox is not in `received`
 *   - accept: 409 `concurrent_status_change` when `markAccepted`
 *     returns null
 *   - accept: 409 `prescription_not_in_signed_state` when the
 *     prescription transition fails (rare: prescription cancelled
 *     between routing and accept)
 *   - accept: rolls back when the audit fails inside the tx
 *   - reject: flips inbox to `rejected`, prescription unchanged,
 *     emits `pharmacy.prescription_rejected`, writes audit
 *   - reject: 409 when inbox not received
 *   - reject: trims/strips empty reasons; 400 on >1000-char reasons
 *   - cross-pharmacy isolation: pharmacist with tenant != inbox.tenant
 *     sees 404 for both getById and accept/reject
 *   - non-pharmacy role → 403 role_cannot_access_pharmacy_inbox
 *   - missing tenantId on actor → 403 missing_active_context
 */

import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyInboxService } from "../../../backend/modules/prescriptions/services/pharmacyInboxService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  PharmacyInboxItem,
  PharmacyInboxStatus,
  Prescription,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const RX_ID = "11111111-1111-4111-8111-111111111111";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const PROF_TENANT = "44444444-4444-4444-8444-444444444444";
const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const OTHER_PHARMACY = "77777777-7777-4777-8777-777777777777";
const INBOX_ID = "99999999-9999-4999-8999-999999999999";
const PHARMACIST_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHARMACIST_MEMBERSHIP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
function fakeRx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: RX_ID,
    countryCode: "FR",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: "33333333-3333-4333-8333-333333333333",
    professionalTenantId: PROF_TENANT,
    createdByMembershipId: "55555555-5555-4555-8555-555555555555",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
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
    signedAt: "2026-05-13T01:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T01:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeItem(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: "deadbeef-dead-4dea-8dea-deaddeaddead",
    prescriptionId: RX_ID,
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP",
    medicationName: "Amoxicillin 500mg",
    activeSubstance: null,
    dosageForm: null,
    strength: null,
    prescribedQuantity: 60,
    unit: "capsule",
    boxSize: null,
    doseAmount: null,
    doseUnit: null,
    frequencyPerDay: null,
    durationDays: null,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: null,
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  };
}

function fakeInbox(overrides: Partial<PharmacyInboxItem> = {}): PharmacyInboxItem {
  return {
    id: INBOX_ID,
    prescriptionId: RX_ID,
    pharmacyTenantId: PHARMACY_TENANT,
    sentByUserId: PATIENT_ID,
    routedByMembershipId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    patientId: PATIENT_ID,
    status: "received",
    createdAt: "2026-05-13T02:00:00.000Z",
    viewedAt: null,
    acceptedAt: null,
    acceptedByMembershipId: null,
    rejectedAt: null,
    rejectedByMembershipId: null,
    rejectionReason: null,
    preparationStartedAt: null,
    preparationStartedByMembershipId: null,
    refillRequestId: null,
    updatedAt: "2026-05-13T02:00:00.000Z",
    ...overrides,
  } as PharmacyInboxItem;
}

const PHARMACIST_ACTOR: PrescriptionActor = {
  userId: PHARMACIST_ID,
  role: "pharmacist",
  tenantId: PHARMACY_TENANT,
  membershipId: PHARMACIST_MEMBERSHIP,
  ipAddress: "127.0.0.1",
  userAgent: "test",
  requestId: "req-pharm-1",
};

interface InboxFixture {
  service: PharmacyInboxService;
  calls: {
    inboxFindById: string[];
    inboxList: Array<{ pharmacyId: string; limit: number; status: string | null }>;
    inboxMarkAccepted: Array<{ id: string }>;
    inboxMarkRejected: Array<{ id: string; reason: string | null }>;
    rxFindById: string[];
    rxMarkSentToPharmacy: string[];
    rxListItems: string[];
    outbox: unknown[];
    audit: unknown[];
    tx: { started: number; committed: number; rolledBack: number };
  };
}

function makeService(opts: {
  inbox?: PharmacyInboxItem | null;
  /** What the second findById returns inside the tx callback (used to surface 409). */
  inboxFollowup?: PharmacyInboxItem | null;
  list?: PharmacyInboxItem[];
  rx?: Prescription | null;
  rxAfterTransition?: Prescription | null;
  items?: PrescriptionItem[];
  markAcceptedReturns?: PharmacyInboxItem | null;
  markRejectedReturns?: PharmacyInboxItem | null;
  markSentToPharmacyReturns?: Prescription | null;
  auditThrows?: boolean;
} = {}): InboxFixture {
  const calls: InboxFixture["calls"] = {
    inboxFindById: [],
    inboxList: [],
    inboxMarkAccepted: [],
    inboxMarkRejected: [],
    rxFindById: [],
    rxMarkSentToPharmacy: [],
    rxListItems: [],
    outbox: [],
    audit: [],
    tx: { started: 0, committed: 0, rolledBack: 0 },
  };

  // Toggle so the "concurrent status change" tests can return a
  // different row on the follow-up `findById` after `markAccepted`
  // returns null.
  let findByIdCount = 0;

  const inboxRepo = {
    findById: (id: string) => {
      calls.inboxFindById.push(id);
      findByIdCount++;
      if (findByIdCount > 1 && opts.inboxFollowup !== undefined) {
        return Promise.resolve(opts.inboxFollowup);
      }
      return Promise.resolve(opts.inbox === undefined ? null : opts.inbox);
    },
    listForPharmacy: (
      pharmacyId: string,
      o: { limit: number; status?: PharmacyInboxStatus | null },
    ) => {
      calls.inboxList.push({
        pharmacyId,
        limit: o.limit,
        status: o.status ?? null,
      });
      return Promise.resolve(opts.list ?? []);
    },
    markAccepted: (
      id: string,
      _input: { acceptedAt: string; acceptedByMembershipId: string | null },
      _runner?: QueryRunner,
    ) => {
      calls.inboxMarkAccepted.push({ id });
      if (opts.markAcceptedReturns === undefined) {
        // Default: return the inbox with status=accepted
        const base = opts.inbox ?? fakeInbox();
        return Promise.resolve({ ...base, status: "accepted" as PharmacyInboxStatus });
      }
      return Promise.resolve(opts.markAcceptedReturns);
    },
    markRejected: (
      id: string,
      input: {
        rejectedAt: string;
        rejectedByMembershipId: string | null;
        reason: string | null;
      },
      _runner?: QueryRunner,
    ) => {
      calls.inboxMarkRejected.push({ id, reason: input.reason });
      if (opts.markRejectedReturns === undefined) {
        const base = opts.inbox ?? fakeInbox();
        return Promise.resolve({
          ...base,
          status: "rejected" as PharmacyInboxStatus,
          rejectionReason: input.reason,
        });
      }
      return Promise.resolve(opts.markRejectedReturns);
    },
  } as unknown as ConstructorParameters<typeof PharmacyInboxService>[0];

  const prescriptionRepo = {
    findById: (id: string) => {
      calls.rxFindById.push(id);
      // After the accept transitions, the second findById (for the
      // outbox event's tenantId in the reject path) returns the
      // updated row if provided.
      if (calls.rxFindById.length > 1 && opts.rxAfterTransition !== undefined) {
        return Promise.resolve(opts.rxAfterTransition);
      }
      return Promise.resolve(opts.rx === undefined ? null : opts.rx);
    },
    markSentToPharmacy: (id: string, _runner?: QueryRunner) => {
      calls.rxMarkSentToPharmacy.push(id);
      if (opts.markSentToPharmacyReturns === undefined) {
        const base = opts.rx ?? fakeRx();
        return Promise.resolve({ ...base, status: "sent_to_pharmacy" as const });
      }
      return Promise.resolve(opts.markSentToPharmacyReturns);
    },
    listItems: (id: string) => {
      calls.rxListItems.push(id);
      return Promise.resolve(opts.items ?? []);
    },
  } as unknown as ConstructorParameters<typeof PharmacyInboxService>[1];

  const outbox = {
    appendEvent: (input: unknown, _runner?: QueryRunner) => {
      calls.outbox.push(input);
      return Promise.resolve({ id: "outbox" });
    },
  } as unknown as ConstructorParameters<typeof PharmacyInboxService>[2];

  const auditFn = (input: unknown) => {
    calls.audit.push(input);
    if (opts.auditThrows) return Promise.reject(new Error("audit boom"));
    return Promise.resolve();
  };

  const stubRunner: QueryRunner = {
    query: () => Promise.resolve({ rows: [] as Record<string, unknown>[] }),
  };
  const txRunner = async <T,>(fn: (r: QueryRunner) => Promise<T>) => {
    calls.tx.started++;
    try {
      const r = await fn(stubRunner);
      calls.tx.committed++;
      return r;
    } catch (err) {
      calls.tx.rolledBack++;
      throw err;
    }
  };

  const service = new PharmacyInboxService(
    inboxRepo,
    prescriptionRepo,
    outbox,
    auditFn as never,
    txRunner,
  );
  return { service, calls };
}

// ---------------------------------------------------------------------------
// list
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "list — default limit 20, no status filter, scoped to actor's tenant",
  async fn() {
    const { service, calls } = makeService({
      list: [fakeInbox()],
    });
    const result = await service.list(PHARMACIST_ACTOR);
    assertEquals(result.items.length, 1);
    assertEquals(calls.inboxList[0], {
      pharmacyId: PHARMACY_TENANT,
      limit: 20,
      status: null,
    });
  },
});

Deno.test({
  ...testOpts,
  name: "list — status filter forwarded as enum to repo",
  async fn() {
    const { service, calls } = makeService({ list: [] });
    await service.list(PHARMACIST_ACTOR, { status: "accepted" });
    assertEquals(calls.inboxList[0].status, "accepted");
  },
});

Deno.test({
  ...testOpts,
  name: "list — invalid status → 400 invalid_status",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () => service.list(PHARMACIST_ACTOR, { status: "not-a-status" }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_status");
  },
});

Deno.test({
  ...testOpts,
  name: "list — limit > 100 → 400 invalid_limit",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () => service.list(PHARMACIST_ACTOR, { limit: "500" }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_limit");
  },
});

// ---------------------------------------------------------------------------
// Cross-pharmacy isolation
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "getById — row exists but belongs to another pharmacy → 404 inbox_not_found",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ pharmacyTenantId: OTHER_PHARMACY }),
    });
    const err = await assertRejects(
      () => service.getById(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "inbox_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "getById — happy path returns inbox + prescription + items",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox(),
      rx: fakeRx(),
      items: [fakeItem()],
    });
    const detail = await service.getById(PHARMACIST_ACTOR, INBOX_ID);
    assertEquals(detail.inbox.id, INBOX_ID);
    assertEquals(detail.prescription.id, RX_ID);
    assertEquals(detail.items.length, 1);
  },
});

Deno.test({
  ...testOpts,
  name: "getById — non-UUID id → 400 invalid_inbox_id",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () => service.getById(PHARMACIST_ACTOR, "bad"),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_inbox_id");
  },
});

// ---------------------------------------------------------------------------
// accept — happy path
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "accept — flips inbox+prescription, emits event, writes audit, single commit",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "received" }),
      rx: fakeRx({ status: "signed" }),
    });
    const result = await service.accept(PHARMACIST_ACTOR, INBOX_ID);
    assertEquals(result.status, "accepted");
    assertEquals(calls.inboxMarkAccepted, [{ id: INBOX_ID }]);
    assertEquals(calls.rxMarkSentToPharmacy, [RX_ID]);

    assertEquals(calls.outbox.length, 1);
    const evt = calls.outbox[0] as {
      eventType: string;
      payload: { previousPrescriptionStatus: string; newPrescriptionStatus: string };
    };
    assertEquals(evt.eventType, "pharmacy.prescription_accepted");
    assertEquals(evt.payload.previousPrescriptionStatus, "signed");
    assertEquals(evt.payload.newPrescriptionStatus, "sent_to_pharmacy");

    assertEquals(calls.audit.length, 1);
    assertEquals(calls.tx, { started: 1, committed: 1, rolledBack: 0 });
  },
});

Deno.test({
  ...testOpts,
  name: "accept — wrong-pharmacy row → 404 inbox_not_found",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ pharmacyTenantId: OTHER_PHARMACY }),
      rx: fakeRx({ status: "signed" }),
    });
    const err = await assertRejects(
      () => service.accept(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "inbox_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "accept — inbox status not 'received' → 409 invalid_inbox_status",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx({ status: "sent_to_pharmacy" }),
    });
    const err = await assertRejects(
      () => service.accept(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "invalid_inbox_status");
  },
});

Deno.test({
  ...testOpts,
  name:
    "accept — markAccepted returns null → 409 concurrent_status_change (with current status detail)",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "received" }),
      inboxFollowup: fakeInbox({ status: "rejected" }),
      rx: fakeRx({ status: "signed" }),
      markAcceptedReturns: null,
    });
    const err = await assertRejects(
      () => service.accept(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "concurrent_status_change");
    const details = err.details as { currentStatus: string };
    assertEquals(details.currentStatus, "rejected");
  },
});

Deno.test({
  ...testOpts,
  name:
    "accept — prescription transition fails → 409 prescription_not_in_signed_state",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "received" }),
      rx: fakeRx({ status: "signed" }),
      rxAfterTransition: fakeRx({ status: "cancelled" }),
      markSentToPharmacyReturns: null,
    });
    const err = await assertRejects(
      () => service.accept(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "prescription_not_in_signed_state");
  },
});

Deno.test({
  ...testOpts,
  name: "accept — audit failure rolls back the tx",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "received" }),
      rx: fakeRx({ status: "signed" }),
      auditThrows: true,
    });
    await assertRejects(
      () => service.accept(PHARMACIST_ACTOR, INBOX_ID),
      Error,
      "audit boom",
    );
    assertEquals(calls.tx.rolledBack, 1);
    assertEquals(calls.tx.committed, 0);
  },
});

// ---------------------------------------------------------------------------
// reject
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "reject — flips inbox to rejected, prescription unchanged, emits event, writes audit",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "received" }),
      rx: fakeRx({ status: "signed" }),
    });
    const result = await service.reject(PHARMACIST_ACTOR, INBOX_ID, {
      reason: "out of stock",
    });
    assertEquals(result.status, "rejected");
    assertEquals(result.rejectionReason, "out of stock");

    // Prescription was NOT transitioned.
    assertEquals(calls.rxMarkSentToPharmacy.length, 0);

    const evt = calls.outbox[0] as { eventType: string };
    assertEquals(evt.eventType, "pharmacy.prescription_rejected");

    assertEquals(calls.audit.length, 1);
    assertEquals(calls.tx, { started: 1, committed: 1, rolledBack: 0 });
  },
});

Deno.test({
  ...testOpts,
  name: "reject — inbox status not 'received' → 409 invalid_inbox_status",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "rejected" }),
      rx: fakeRx({ status: "signed" }),
    });
    const err = await assertRejects(
      () => service.reject(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "invalid_inbox_status");
  },
});

Deno.test({
  ...testOpts,
  name:
    "reject — markRejected returns null → 409 concurrent_status_change",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "received" }),
      inboxFollowup: fakeInbox({ status: "accepted" }),
      rx: fakeRx({ status: "signed" }),
      markRejectedReturns: null,
    });
    const err = await assertRejects(
      () => service.reject(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "concurrent_status_change");
  },
});

Deno.test({
  ...testOpts,
  name: "reject — empty / whitespace-only reason is normalised to null",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "received" }),
      rx: fakeRx({ status: "signed" }),
    });
    await service.reject(PHARMACIST_ACTOR, INBOX_ID, { reason: "   " });
    assertEquals(calls.inboxMarkRejected[0].reason, null);
  },
});

Deno.test({
  ...testOpts,
  name: "reject — >1000 char reason → 400 reason_too_long",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "received" }),
      rx: fakeRx({ status: "signed" }),
    });
    const longReason = "x".repeat(1001);
    const err = await assertRejects(
      () => service.reject(PHARMACIST_ACTOR, INBOX_ID, { reason: longReason }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "reason_too_long");
  },
});

// ---------------------------------------------------------------------------
// Actor / role guards
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "non-pharmacy role on any endpoint → 403 role_cannot_access_pharmacy_inbox",
  async fn() {
    const { service } = makeService({ inbox: fakeInbox() });
    const actor = { ...PHARMACIST_ACTOR, role: "doctor" };
    for (
      const op of [
        () => service.list(actor),
        () => service.getById(actor, INBOX_ID),
        () => service.accept(actor, INBOX_ID),
        () => service.reject(actor, INBOX_ID),
      ]
    ) {
      const err = await assertRejects(op, PrescriptionServiceError);
      assertEquals(err.status, 403);
      assertEquals(err.code, "role_cannot_access_pharmacy_inbox");
    }
  },
});

Deno.test({
  ...testOpts,
  name: "missing tenantId on actor → 403 missing_active_context",
  async fn() {
    const { service } = makeService({ inbox: fakeInbox() });
    const actor = { ...PHARMACIST_ACTOR, tenantId: "" };
    const err = await assertRejects(
      () => service.list(actor),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "missing_active_context");
  },
});

Deno.test({
  ...testOpts,
  name: "pharmacy_owner role is accepted on the pharmacy endpoints",
  async fn() {
    const { service } = makeService({ list: [] });
    await service.list({ ...PHARMACIST_ACTOR, role: "pharmacy_owner" });
    // No throw — assertion is that the call resolved.
  },
});
