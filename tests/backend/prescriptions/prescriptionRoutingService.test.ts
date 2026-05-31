/**
 * Unit tests for `PrescriptionRoutingService.routeToPharmacy`
 *  — Phase 2 PR 3 patient-controlled pharmacy routing.
 *
 * Coverage:
 *   - happy path with explicit `pharmacyTenantId` body override:
 *     inbox row created, outbox event emitted with `usedDefaultPharmacy: false`,
 *     audit row written, single committed transaction.
 *   - happy path with default-pharmacy fallback: body omits the
 *     override, service reads `auth.users.preferred_pharmacy_tenant_id`
 *     via `UserPreferencesRepository`, event payload reflects
 *     `usedDefaultPharmacy: true`.
 *   - 400 `no_pharmacy_selected` when neither override nor default exists.
 *   - 400 `invalid_target_pharmacy` when the tenant lookup says
 *     "not a pharmacy or not active".
 *   - 400 `invalid_pharmacy_tenant_id` when override is not a UUID.
 *   - 400 `invalid_prescription_id` when path id is not a UUID.
 *   - 403 `role_cannot_route` for non-patient actors.
 *   - 404 `prescription_not_found` when the prescription is missing.
 *   - 403 `not_patient_of_prescription` when the prescription belongs
 *     to a different patient.
 *   - 409 `prescription_not_signed` when the prescription is not yet
 *     signed (draft / clinically_validated / cancelled).
 *   - 409 `already_routed_to_pharmacy` when an inbox row already
 *     exists for this (prescription, pharmacy) pair.
 *   - 409 `already_accepted_elsewhere` when another pharmacy has
 *     already accepted the same prescription.
 *   - transactional rollback: when the audit log throws inside the tx,
 *     no inbox row, no outbox event remain committed (in the fakes the
 *     tx callback rolls back and our fake records `rolledBack`).
 *
 * The tests are pure-unit — repositories and the audit + outbox + tx
 * runner are all in-memory fakes. Integration with real Postgres is
 * exercised separately by route + smoke tests.
 */

import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PrescriptionRoutingService } from "../../../backend/modules/prescriptions/services/prescriptionRoutingService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  PharmacyInboxItem,
  Prescription,
  PrescriptionStatus,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

// ---------------------------------------------------------------------------
// Fixture builders
// ---------------------------------------------------------------------------

const RX_ID = "11111111-1111-4111-8111-111111111111";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const PRESCRIBER_ID = "33333333-3333-4333-8333-333333333333";
const PROFESSIONAL_TENANT = "44444444-4444-4444-8444-444444444444";
const PATIENT_MEMBERSHIP = "55555555-5555-4555-8555-555555555555";
const PHARMACY_OVERRIDE = "66666666-6666-4666-8666-666666666666";
const PHARMACY_DEFAULT = "77777777-7777-4777-8777-777777777777";
const PHARMACY_OTHER = "88888888-8888-4888-8888-888888888888";

function fakeRx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: RX_ID,
    countryCode: "FR",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: PRESCRIBER_ID,
    professionalTenantId: PROFESSIONAL_TENANT,
    createdByMembershipId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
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

function fakeInbox(overrides: Partial<PharmacyInboxItem> = {}): PharmacyInboxItem {
  return {
    id: "99999999-9999-4999-8999-999999999999",
    prescriptionId: RX_ID,
    pharmacyTenantId: PHARMACY_OVERRIDE,
    sentByUserId: PATIENT_ID,
    routedByMembershipId: PATIENT_MEMBERSHIP,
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

const PATIENT_ACTOR: PrescriptionActor = {
  userId: PATIENT_ID,
  role: "patient",
  tenantId: "patient-tenant-0000-0000-000000000000",
  membershipId: PATIENT_MEMBERSHIP,
  ipAddress: "127.0.0.1",
  userAgent: "test",
  requestId: "req-route-1",
};

interface RoutingFixture {
  service: PrescriptionRoutingService;
  calls: {
    rxFindById: string[];
    inboxFindByPair: Array<{ rxId: string; pharmacyId: string }>;
    inboxFindAccepted: string[];
    inboxCreate: unknown[];
    prefsLookup: string[];
    tenantsCheck: string[];
    outbox: unknown[];
    audit: unknown[];
    tx: { started: number; committed: number; rolledBack: number };
  };
}

function makeService(opts: {
  rx?: Prescription | null;
  existingInbox?: PharmacyInboxItem | null;
  acceptedElsewhere?: PharmacyInboxItem | null;
  preferredPharmacy?: string | null;
  /** Tenant IDs for which `isActivePharmacyTenant` returns true. */
  activePharmacies?: ReadonlySet<string>;
  inboxCreateReturns?: PharmacyInboxItem;
  auditThrows?: boolean;
  inboxCreateThrows?: boolean;
} = {}): RoutingFixture {
  const calls: RoutingFixture["calls"] = {
    rxFindById: [],
    inboxFindByPair: [],
    inboxFindAccepted: [],
    inboxCreate: [],
    prefsLookup: [],
    tenantsCheck: [],
    outbox: [],
    audit: [],
    tx: { started: 0, committed: 0, rolledBack: 0 },
  };

  const prescriptionRepo = {
    findById: (id: string) => {
      calls.rxFindById.push(id);
      return Promise.resolve(opts.rx === undefined ? null : opts.rx);
    },
  } as unknown as ConstructorParameters<typeof PrescriptionRoutingService>[0];

  const inboxRepo = {
    findByPrescriptionAndPharmacy: (rxId: string, pharmacyId: string) => {
      calls.inboxFindByPair.push({ rxId, pharmacyId });
      return Promise.resolve(opts.existingInbox ?? null);
    },
    findActiveAcceptedRow: (rxId: string) => {
      calls.inboxFindAccepted.push(rxId);
      return Promise.resolve(opts.acceptedElsewhere ?? null);
    },
    create: (input: unknown, _runner?: QueryRunner) => {
      calls.inboxCreate.push(input);
      if (opts.inboxCreateThrows) {
        return Promise.reject(new Error("inbox create boom"));
      }
      return Promise.resolve(opts.inboxCreateReturns ?? fakeInbox());
    },
  } as unknown as ConstructorParameters<typeof PrescriptionRoutingService>[1];

  const userPrefsRepo = {
    findPreferredPharmacyTenantId: (userId: string) => {
      calls.prefsLookup.push(userId);
      return Promise.resolve(opts.preferredPharmacy ?? null);
    },
  } as unknown as ConstructorParameters<typeof PrescriptionRoutingService>[2];

  const outbox = {
    appendEvent: (input: unknown, _runner?: QueryRunner) => {
      calls.outbox.push(input);
      return Promise.resolve({ id: "outbox-id" });
    },
  } as unknown as ConstructorParameters<typeof PrescriptionRoutingService>[4];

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

  const tenantsRepo = {
    isActivePharmacyTenant: (id: string) => {
      calls.tenantsCheck.push(id);
      return Promise.resolve(opts.activePharmacies?.has(id) ?? false);
    },
    findPharmacyDisplayName: () => Promise.resolve("Test Pharmacy"),
  } as unknown as ConstructorParameters<typeof PrescriptionRoutingService>[3];

  const service = new PrescriptionRoutingService(
    prescriptionRepo,
    inboxRepo,
    userPrefsRepo,
    tenantsRepo,
    outbox,
    auditFn as never,
    txRunner,
  );

  return { service, calls };
}

// ---------------------------------------------------------------------------
// Happy path — explicit override
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy — body override creates inbox row, emits event, writes audit, single commit",
  async fn() {
    const inbox = fakeInbox({ pharmacyTenantId: PHARMACY_OVERRIDE });
    const { service, calls } = makeService({
      rx: fakeRx({ status: "signed" }),
      activePharmacies: new Set([PHARMACY_OVERRIDE]),
      inboxCreateReturns: inbox,
    });

    const result = await service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
      pharmacyTenantId: PHARMACY_OVERRIDE,
    });

    assertEquals(result.pharmacyTenantId, PHARMACY_OVERRIDE);
    assertEquals(calls.inboxCreate.length, 1);
    const createdInput = calls.inboxCreate[0] as Record<string, unknown>;
    assertEquals(createdInput.pharmacyTenantId, PHARMACY_OVERRIDE);
    assertEquals(createdInput.routedByUserId, PATIENT_ID);
    assertEquals(createdInput.patientId, PATIENT_ID);
    assertEquals(createdInput.routedByMembershipId, PATIENT_MEMBERSHIP);

    // Override path skips the preferences lookup.
    assertEquals(calls.prefsLookup.length, 0);

    assertEquals(calls.outbox.length, 1);
    const evt = calls.outbox[0] as { eventType: string; payload: { usedDefaultPharmacy: boolean; pharmacyTenantId: string } };
    assertEquals(evt.eventType, "prescription.routed_to_pharmacy");
    assertEquals(evt.payload.usedDefaultPharmacy, false);
    assertEquals(evt.payload.pharmacyTenantId, PHARMACY_OVERRIDE);

    assertEquals(calls.audit.length, 1);
    const audit = calls.audit[0] as { purpose: string };
    assertEquals(audit.purpose, "prescription.routed_to_pharmacy");

    assertEquals(calls.tx, { started: 1, committed: 1, rolledBack: 0 });
  },
});

// ---------------------------------------------------------------------------
// Happy path — default-pharmacy fallback
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy — no body falls back to patient's preferred pharmacy",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx({ status: "signed" }),
      preferredPharmacy: PHARMACY_DEFAULT,
      activePharmacies: new Set([PHARMACY_DEFAULT]),
      inboxCreateReturns: fakeInbox({ pharmacyTenantId: PHARMACY_DEFAULT }),
    });

    const result = await service.routeToPharmacy(PATIENT_ACTOR, RX_ID);

    assertEquals(result.pharmacyTenantId, PHARMACY_DEFAULT);
    assertEquals(calls.prefsLookup, [PATIENT_ID]);
    assertEquals(calls.tenantsCheck, [PHARMACY_DEFAULT]);

    const evt = calls.outbox[0] as { payload: { usedDefaultPharmacy: boolean; pharmacyTenantId: string } };
    assertEquals(evt.payload.usedDefaultPharmacy, true);
    assertEquals(evt.payload.pharmacyTenantId, PHARMACY_DEFAULT);
  },
});

// ---------------------------------------------------------------------------
// Validation failures
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "routeToPharmacy — no override and no default → 400 no_pharmacy_selected",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx({ status: "signed" }),
      preferredPharmacy: null,
    });
    const err = await assertRejects(
      () => service.routeToPharmacy(PATIENT_ACTOR, RX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "no_pharmacy_selected");
    // No inbox row, no outbox, no audit, no tx.
    assertEquals(calls.inboxCreate.length, 0);
    assertEquals(calls.tx.started, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy — tenant is not an active pharmacy → 400 invalid_target_pharmacy",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({ status: "signed" }),
      activePharmacies: new Set(),
    });
    const err = await assertRejects(
      () =>
        service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
          pharmacyTenantId: PHARMACY_OVERRIDE,
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_target_pharmacy");
  },
});

Deno.test({
  ...testOpts,
  name: "routeToPharmacy — non-UUID override → 400 invalid_pharmacy_tenant_id",
  async fn() {
    const { service } = makeService({ rx: fakeRx({ status: "signed" }) });
    const err = await assertRejects(
      () =>
        service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
          pharmacyTenantId: "not-a-uuid",
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_pharmacy_tenant_id");
  },
});

Deno.test({
  ...testOpts,
  name: "routeToPharmacy — non-UUID prescription id → 400 invalid_prescription_id",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () =>
        service.routeToPharmacy(PATIENT_ACTOR, "bad-id", {
          pharmacyTenantId: PHARMACY_OVERRIDE,
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_prescription_id");
  },
});

// ---------------------------------------------------------------------------
// Actor / ownership failures
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "routeToPharmacy — pharmacist role → 403 role_cannot_route",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({ status: "signed" }),
      activePharmacies: new Set([PHARMACY_OVERRIDE]),
    });
    const err = await assertRejects(
      () =>
        service.routeToPharmacy(
          { ...PATIENT_ACTOR, role: "pharmacist", userId: PRESCRIBER_ID },
          RX_ID,
          { pharmacyTenantId: PHARMACY_OVERRIDE },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "role_cannot_route");
  },
});

Deno.test({
  ...testOpts,
  name: "routeToPharmacy — prescriber uses patient default pharmacy",
  async fn() {
    const DOCTOR_ACTOR: PrescriptionActor = {
      userId: PRESCRIBER_ID,
      role: "doctor",
      tenantId: PROFESSIONAL_TENANT,
      membershipId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    };
    const { service, calls } = makeService({
      rx: fakeRx({ status: "signed" }),
      preferredPharmacy: PHARMACY_DEFAULT,
      activePharmacies: new Set([PHARMACY_DEFAULT]),
    });

    const inbox = await service.routeToPharmacy(DOCTOR_ACTOR, RX_ID, {});

    assertEquals(calls.prefsLookup, [PATIENT_ID]);
    const createInput = calls.inboxCreate[0] as { pharmacyTenantId: string };
    assertEquals(createInput.pharmacyTenantId, PHARMACY_DEFAULT);
  },
});

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy — wrong patient (rx.patientId != actor.userId) → 403 not_patient_of_prescription",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({
        status: "signed",
        patientId: "deadbeef-dead-4dea-8dea-deaddeaddead",
      }),
      activePharmacies: new Set([PHARMACY_OVERRIDE]),
    });
    const err = await assertRejects(
      () =>
        service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
          pharmacyTenantId: PHARMACY_OVERRIDE,
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "not_patient_of_prescription");
  },
});

Deno.test({
  ...testOpts,
  name: "routeToPharmacy — prescription missing → 404 prescription_not_found",
  async fn() {
    const { service } = makeService({ rx: null });
    const err = await assertRejects(
      () =>
        service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
          pharmacyTenantId: PHARMACY_OVERRIDE,
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "prescription_not_found");
  },
});

// ---------------------------------------------------------------------------
// Status-machine failures
// ---------------------------------------------------------------------------

for (
  const badStatus of [
    "draft",
    "clinically_validated",
    "sent_to_pharmacy",
    "cancelled",
    "expired",
  ] as PrescriptionStatus[]
) {
  Deno.test({
    ...testOpts,
    name: `routeToPharmacy — status "${badStatus}" → 409 prescription_not_signed`,
    async fn() {
      const { service } = makeService({
        rx: fakeRx({ status: badStatus }),
        activePharmacies: new Set([PHARMACY_OVERRIDE]),
      });
      const err = await assertRejects(
        () =>
          service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
            pharmacyTenantId: PHARMACY_OVERRIDE,
          }),
        PrescriptionServiceError,
      );
      assertEquals(err.status, 409);
      assertEquals(err.code, "prescription_not_signed");
    },
  });
}

// ---------------------------------------------------------------------------
// Duplicate / already-accepted blocks
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy — existing inbox row for same pair → 409 already_routed_to_pharmacy",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx({ status: "signed" }),
      activePharmacies: new Set([PHARMACY_OVERRIDE]),
      existingInbox: fakeInbox({ pharmacyTenantId: PHARMACY_OVERRIDE, status: "received" }),
    });
    const err = await assertRejects(
      () =>
        service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
          pharmacyTenantId: PHARMACY_OVERRIDE,
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "already_routed_to_pharmacy");
    // No tx should have opened.
    assertEquals(calls.tx.started, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy — another pharmacy already accepted → 409 already_accepted_elsewhere",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({ status: "signed" }),
      activePharmacies: new Set([PHARMACY_OVERRIDE]),
      acceptedElsewhere: fakeInbox({
        pharmacyTenantId: PHARMACY_OTHER,
        status: "accepted",
      }),
    });
    const err = await assertRejects(
      () =>
        service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
          pharmacyTenantId: PHARMACY_OVERRIDE,
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "already_accepted_elsewhere");
    const details = err.details as {
      acceptedByPharmacyTenantId: string;
      inboxStatus: string;
    };
    assertEquals(details.acceptedByPharmacyTenantId, PHARMACY_OTHER);
    assertEquals(details.inboxStatus, "accepted");
  },
});

// ---------------------------------------------------------------------------
// Transactional rollback
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy — audit failure inside tx rolls back (no committed inbox row)",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx({ status: "signed" }),
      activePharmacies: new Set([PHARMACY_OVERRIDE]),
      auditThrows: true,
    });
    await assertRejects(
      () =>
        service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
          pharmacyTenantId: PHARMACY_OVERRIDE,
        }),
      Error,
      "audit boom",
    );
    assertEquals(calls.tx, { started: 1, committed: 0, rolledBack: 1 });
    // Inbox + outbox WERE called (inside the tx) but the rollback
    // (in real Postgres) un-does them. In the fake we just assert
    // that the rollback path was taken.
    assertEquals(calls.inboxCreate.length, 1);
    assertEquals(calls.outbox.length, 1);
  },
});

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy — inbox.create throws inside tx → rolls back, no outbox/audit",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx({ status: "signed" }),
      activePharmacies: new Set([PHARMACY_OVERRIDE]),
      inboxCreateThrows: true,
    });
    await assertRejects(
      () =>
        service.routeToPharmacy(PATIENT_ACTOR, RX_ID, {
          pharmacyTenantId: PHARMACY_OVERRIDE,
        }),
      Error,
      "inbox create boom",
    );
    assertEquals(calls.tx.rolledBack, 1);
    assertEquals(calls.outbox.length, 0);
    assertEquals(calls.audit.length, 0);
  },
});

// ---------------------------------------------------------------------------
// Misc actor edge cases
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "routeToPharmacy — missing tenantId on actor → 403 missing_active_context",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({ status: "signed" }),
      activePharmacies: new Set([PHARMACY_OVERRIDE]),
    });
    const err = await assertRejects(
      () =>
        service.routeToPharmacy(
          { ...PATIENT_ACTOR, tenantId: "" },
          RX_ID,
          { pharmacyTenantId: PHARMACY_OVERRIDE },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "missing_active_context");
  },
});
