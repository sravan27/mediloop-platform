/**
 * Unit tests for `PharmacyPreparationService` — Phase 2 PR 4.
 *
 * Coverage:
 *
 * startPreparation
 * ----------------
 *   - happy path: accepted -> preparing, returns summary, emits
 *     `pharmacy.preparation_started`, writes audit (with snapshot),
 *     single committed tx
 *   - 400 invalid_inbox_id
 *   - 401 missing_actor                  (no userId)
 *   - 403 missing_active_context         (actor without tenantId)
 *   - 403 role_cannot_access_pharmacy_inbox (non-pharmacy role)
 *   - 404 inbox_not_found                (other pharmacy)
 *   - 404 inbox_not_found                (row missing entirely)
 *   - 409 invalid_inbox_status           (received - not yet accepted)
 *   - 409 invalid_inbox_status           (rejected)
 *   - 409 invalid_inbox_status           (already preparing)
 *   - 409 invalid_inbox_status           (ready / dispensed / cancelled)
 *   - 409 concurrent_status_change       (markPreparing returns null)
 *   - audit failure rolls back the tx (no outbox / no inbox flip)
 *   - stock-state coverage: in_stock / low_stock / partially_available /
 *     out_of_stock / under_order / discontinued / generic_available
 *   - overall status rollup
 *   - prescription with zero items returns empty `items` and
 *     `overallStatus === "needs_attention"`
 *
 * getPreparation
 * --------------
 *   - 400 invalid_inbox_id
 *   - 404 inbox_not_found (cross-pharmacy)
 *   - 409 invalid_inbox_status (accepted - not yet started)
 *   - happy path while in `preparing`: returns live availability
 */

import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyPreparationService } from "../../../backend/modules/prescriptions/services/pharmacyPreparationService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  MedicationAvailabilityStatus,
  PharmacyInboxItem,
  PharmacyInboxStatus,
  PharmacyStockItem,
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
const ITEM_1_ID = "deadbeef-dead-4dea-8dea-deaddeaddead";
const ITEM_2_ID = "cafebabe-cafe-4caf-8caf-cafecafecafe";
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
    status: "sent_to_pharmacy",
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
    updatedAt: "2026-05-13T02:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeItem(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: ITEM_1_ID,
    prescriptionId: RX_ID,
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP",
    medicationName: "Amoxicillin 500mg",
    activeSubstance: "amoxicillin",
    dosageForm: "capsule",
    strength: "500mg",
    prescribedQuantity: 14,
    unit: "capsule",
    boxSize: null,
    doseAmount: null,
    doseUnit: null,
    frequencyPerDay: null,
    durationDays: null,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: "GRP-AMOX-500",
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  };
}

function fakeInbox(
  overrides: Partial<PharmacyInboxItem> = {},
): PharmacyInboxItem {
  return {
    id: INBOX_ID,
    prescriptionId: RX_ID,
    pharmacyTenantId: PHARMACY_TENANT,
    sentByUserId: PATIENT_ID,
    routedByMembershipId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    patientId: PATIENT_ID,
    status: "accepted",
    createdAt: "2026-05-13T02:00:00.000Z",
    viewedAt: null,
    acceptedAt: "2026-05-13T02:30:00.000Z",
    acceptedByMembershipId: PHARMACIST_MEMBERSHIP,
    rejectedAt: null,
    rejectedByMembershipId: null,
    rejectionReason: null,
    preparationStartedAt: null,
    preparationStartedByMembershipId: null,
    refillRequestId: null,
    updatedAt: "2026-05-13T02:30:00.000Z",
    ...overrides,
  } as PharmacyInboxItem;
}

function fakeStock(
  overrides: Partial<PharmacyStockItem> = {},
): PharmacyStockItem {
  return {
    id: "stock-1",
    pharmacyTenantId: PHARMACY_TENANT,
    medicationCatalogId: "catalog-1",
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP",
    medicationName: "Amoxicillin 500mg",
    activeSubstance: "amoxicillin",
    genericGroupCode: "GRP-AMOX-500",
    quantityAvailable: 100,
    quantityReserved: 0,
    reorderThreshold: 5,
    reorderQuantity: 50,
    availabilityStatus: "in_stock" as MedicationAvailabilityStatus,
    supplierReference: null,
    expiryDate: "2027-01-01",
    batchNumber: null,
    unitCost: 1.2,
    salePrice: 3.4,
    reimbursementRate: 65,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as PharmacyStockItem;
}

const PHARMACIST_ACTOR: PrescriptionActor = {
  userId: PHARMACIST_ID,
  role: "pharmacist",
  tenantId: PHARMACY_TENANT,
  membershipId: PHARMACIST_MEMBERSHIP,
  ipAddress: "127.0.0.1",
  userAgent: "test",
  requestId: "req-prep-1",
};

interface PrepFixture {
  service: PharmacyPreparationService;
  calls: {
    inboxFindById: string[];
    inboxMarkPreparing: Array<{
      id: string;
      preparationStartedByMembershipId: string | null;
    }>;
    rxFindById: string[];
    rxListItems: string[];
    stockFindExact: Array<{
      pharmacyId: string;
      codes: ReadonlyArray<{ code: string; codeSystem: string }>;
    }>;
    stockFindGeneric: Array<{ pharmacyId: string }>;
    stockFindPending: Array<{ pharmacyId: string }>;
    outbox: Array<{
      eventType: string;
      payload: Record<string, unknown>;
      metadata: Record<string, unknown>;
    }>;
    audit: Array<{
      purpose: string;
      patientId: string | undefined;
      metadata: Record<string, unknown>;
    }>;
    tx: { started: number; committed: number; rolledBack: number };
  };
}

const REFILL_ID = "88888888-8888-4888-8888-888888888888";

function makeService(opts: {
  inbox?: PharmacyInboxItem | null;
  /** Follow-up findById return inside the tx (for concurrent_status_change). */
  inboxFollowup?: PharmacyInboxItem | null;
  rx?: Prescription | null;
  items?: PrescriptionItem[];
  exactStock?: PharmacyStockItem[];
  genericAlternatives?: PharmacyStockItem[];
  pendingSupplierInfo?: Map<string, { expectedRestockDate: string | null }>;
  markPreparingReturns?: PharmacyInboxItem | null;
  auditThrows?: boolean;
  refill?: {
    id: string;
    status: string;
    securedArtifactId?: string | null;
  } | null;
  securedArtifact?: { id: string; status: string; expiresAt?: string | null } | null;
} = {}): PrepFixture {
  const calls: PrepFixture["calls"] = {
    inboxFindById: [],
    inboxMarkPreparing: [],
    rxFindById: [],
    rxListItems: [],
    stockFindExact: [],
    stockFindGeneric: [],
    stockFindPending: [],
    outbox: [],
    audit: [],
    tx: { started: 0, committed: 0, rolledBack: 0 },
  };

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
    markPreparing: (
      id: string,
      input: {
        preparationStartedAt: string;
        preparationStartedByMembershipId: string | null;
      },
      _runner?: QueryRunner,
    ) => {
      calls.inboxMarkPreparing.push({
        id,
        preparationStartedByMembershipId: input.preparationStartedByMembershipId,
      });
      if (opts.markPreparingReturns === undefined) {
        const base = opts.inbox ?? fakeInbox();
        return Promise.resolve({
          ...base,
          status: "preparing" as PharmacyInboxStatus,
          preparationStartedAt: input.preparationStartedAt,
          preparationStartedByMembershipId: input.preparationStartedByMembershipId,
        });
      }
      return Promise.resolve(opts.markPreparingReturns);
    },
  } as unknown as ConstructorParameters<typeof PharmacyPreparationService>[0];

  const prescriptionRepo = {
    findById: (id: string) => {
      calls.rxFindById.push(id);
      return Promise.resolve(opts.rx === undefined ? null : opts.rx);
    },
    listItems: (id: string) => {
      calls.rxListItems.push(id);
      return Promise.resolve(opts.items ?? []);
    },
  } as unknown as ConstructorParameters<typeof PharmacyPreparationService>[1];

  const stockRepo = {
    findExactByMedicationCodes: (
      pharmacyId: string,
      codes: ReadonlyArray<{ code: string; codeSystem: string }>,
    ) => {
      calls.stockFindExact.push({ pharmacyId, codes });
      return Promise.resolve(opts.exactStock ?? []);
    },
    findGenericAlternatives: (pharmacyId: string) => {
      calls.stockFindGeneric.push({ pharmacyId });
      return Promise.resolve(opts.genericAlternatives ?? []);
    },
    findPendingSupplierOrderInfo: (pharmacyId: string) => {
      calls.stockFindPending.push({ pharmacyId });
      return Promise.resolve(opts.pendingSupplierInfo ?? new Map());
    },
  } as unknown as ConstructorParameters<typeof PharmacyPreparationService>[2];

  const refillRepo = {
    findById: (id: string) =>
      Promise.resolve(
        opts.refill === undefined
          ? null
          : opts.refill
            ? {
              id: opts.refill.id,
              status: opts.refill.status,
              securedArtifactId: opts.refill.securedArtifactId ?? null,
            }
            : null,
      ),
  } as unknown as ConstructorParameters<typeof PharmacyPreparationService>[3];

  const securedArtifactRepo = {
    findById: (id: string) =>
      Promise.resolve(
        opts.securedArtifact == null
          ? null
          : {
            id,
            prescriptionId: RX_ID,
            artifactType: "canonical_payload",
            revokedAt: null,
            expiresAt: opts.securedArtifact.expiresAt ?? null,
            metadata: {},
            createdAt: "2026-05-13T00:00:00.000Z",
          },
      ),
  } as unknown as ConstructorParameters<typeof PharmacyPreparationService>[4];

  const outbox = {
    appendEvent: (input: unknown, _runner?: QueryRunner) => {
      calls.outbox.push(input as PrepFixture["calls"]["outbox"][0]);
      return Promise.resolve({ id: "outbox" });
    },
  } as unknown as ConstructorParameters<typeof PharmacyPreparationService>[5];

  const auditFn = (input: unknown) => {
    calls.audit.push(
      input as PrepFixture["calls"]["audit"][0],
    );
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

  const service = new PharmacyPreparationService(
    inboxRepo,
    prescriptionRepo,
    stockRepo,
    refillRepo,
    securedArtifactRepo,
    outbox,
    auditFn as never,
    txRunner,
  );
  return { service, calls };
}

// ---------------------------------------------------------------------------
// startPreparation — happy path
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "startPreparation — accepted -> preparing, returns summary, audits + outbox in one tx",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [fakeStock({ quantityAvailable: 100 })],
    });

    const result = await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);

    assertEquals(calls.inboxMarkPreparing.length, 1);
    assertEquals(calls.inboxMarkPreparing[0].id, INBOX_ID);
    assertEquals(
      calls.inboxMarkPreparing[0].preparationStartedByMembershipId,
      PHARMACIST_MEMBERSHIP,
    );
    assertEquals(calls.outbox.length, 1);
    assertEquals(calls.audit.length, 1);
    assertEquals(calls.tx.started, 1);
    assertEquals(calls.tx.committed, 1);
    assertEquals(calls.tx.rolledBack, 0);

    assertStrictEquals(result.inbox.status, "preparing");
    assertStrictEquals(result.overallStatus, "ready_to_assemble");
    assertEquals(result.items.length, 1);
    assertStrictEquals(result.items[0].primaryTag, "in_stock");
    assertStrictEquals(result.prescription.id, RX_ID);
    assertStrictEquals(result.prescription.patientId, PATIENT_ID);
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — emits pharmacy.preparation_started with snapshot in payload",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [fakeStock()],
    });
    await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    const ev = calls.outbox[0];
    assertStrictEquals(ev.eventType, "pharmacy.preparation_started");
    assertStrictEquals(
      (ev.payload as Record<string, unknown>).prescriptionId,
      RX_ID,
    );
    assertStrictEquals(
      (ev.payload as Record<string, unknown>).inboxId,
      INBOX_ID,
    );
    assertStrictEquals(
      (ev.payload as Record<string, unknown>).overallStatus,
      "ready_to_assemble",
    );
    assertStrictEquals(
      (ev.payload as Record<string, unknown>).itemCount,
      1,
    );
    assertStrictEquals(
      (ev.metadata as Record<string, unknown>).startedByUserId,
      PHARMACIST_ID,
    );
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — audit log includes per-item availability snapshot",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [fakeStock()],
    });
    await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    const a = calls.audit[0];
    assertStrictEquals(a.purpose, "pharmacy.preparation_started");
    assertStrictEquals(a.patientId, PATIENT_ID);
    const snap = (a.metadata as Record<string, unknown>).availabilitySnapshot;
    assertEquals(Array.isArray(snap), true);
    assertEquals((snap as unknown[]).length, 1);
  },
});

// ---------------------------------------------------------------------------
// startPreparation — guards / 4xx
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "startPreparation — invalid UUID → 400 invalid_inbox_id",
  async fn() {
    const { service } = makeService({ inbox: fakeInbox() });
    const err = await assertRejects(
      () => service.startPreparation(PHARMACIST_ACTOR, "not-a-uuid"),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_inbox_id");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — actor without userId → 401 missing_actor",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () =>
        service.startPreparation(
          { ...PHARMACIST_ACTOR, userId: "" } as PrescriptionActor,
          INBOX_ID,
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 401);
    assertEquals(err.code, "missing_actor");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — actor without tenantId → 403 missing_active_context",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () =>
        service.startPreparation(
          { ...PHARMACIST_ACTOR, tenantId: "" } as PrescriptionActor,
          INBOX_ID,
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "missing_active_context");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — non-pharmacy role → 403 role_cannot_access_pharmacy_inbox",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () =>
        service.startPreparation(
          { ...PHARMACIST_ACTOR, role: "doctor" } as PrescriptionActor,
          INBOX_ID,
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "role_cannot_access_pharmacy_inbox");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — pharmacy_owner role is allowed",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [fakeStock()],
    });
    const result = await service.startPreparation(
      { ...PHARMACIST_ACTOR, role: "pharmacy_owner" },
      INBOX_ID,
    );
    assertStrictEquals(result.inbox.status, "preparing");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — inbox row of another pharmacy → 404 inbox_not_found",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ pharmacyTenantId: OTHER_PHARMACY, status: "accepted" }),
    });
    const err = await assertRejects(
      () => service.startPreparation(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "inbox_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — inbox missing → 404 inbox_not_found",
  async fn() {
    const { service } = makeService({ inbox: null });
    const err = await assertRejects(
      () => service.startPreparation(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "inbox_not_found");
  },
});

// ---------------------------------------------------------------------------
// startPreparation — invalid statuses
// ---------------------------------------------------------------------------

for (
  const badStatus of [
    "received",
    "rejected",
    "preparing",
    "ready",
    "dispensed",
    "cancelled",
  ] as const
) {
  Deno.test({
    ...testOpts,
    name: `startPreparation — inbox in "${badStatus}" → 409 invalid_inbox_status`,
    async fn() {
      const { service, calls } = makeService({
        inbox: fakeInbox({ status: badStatus }),
      });
      const err = await assertRejects(
        () => service.startPreparation(PHARMACIST_ACTOR, INBOX_ID),
        PrescriptionServiceError,
      );
      assertEquals(err.status, 409);
      assertEquals(err.code, "invalid_inbox_status");
      assertEquals(calls.inboxMarkPreparing.length, 0);
      assertEquals(calls.tx.started, 0);
    },
  });
}

// ---------------------------------------------------------------------------
// Concurrency
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "startPreparation — markPreparing returns null → 409 concurrent_status_change",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      inboxFollowup: fakeInbox({ status: "preparing" }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [fakeStock()],
      markPreparingReturns: null,
    });

    const err = await assertRejects(
      () => service.startPreparation(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "concurrent_status_change");
    assertEquals(calls.outbox.length, 0);
    assertEquals(calls.audit.length, 0);
    assertEquals(calls.tx.rolledBack, 1);
  },
});

// ---------------------------------------------------------------------------
// Audit rollback
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "startPreparation — audit failure rolls back tx (no outbox commit)",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [fakeStock()],
      auditThrows: true,
    });

    await assertRejects(
      () => service.startPreparation(PHARMACIST_ACTOR, INBOX_ID),
      Error,
      "audit boom",
    );

    assertEquals(calls.inboxMarkPreparing.length, 1);
    assertEquals(calls.outbox.length, 1); // outbox.appendEvent ran but tx rolled back
    assertEquals(calls.audit.length, 1);
    assertEquals(calls.tx.rolledBack, 1);
    assertEquals(calls.tx.committed, 0);
  },
});

// ---------------------------------------------------------------------------
// Stock-state coverage (end-to-end through the service)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "startPreparation — partially_available when stock < prescribed qty",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem({ prescribedQuantity: 30 })],
      exactStock: [fakeStock({ quantityAvailable: 10 })],
    });
    const result = await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    assertStrictEquals(result.items[0].primaryTag, "partially_available");
    assertStrictEquals(result.overallStatus, "needs_attention");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — out_of_stock when no exact stock and no supplier order",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [], // pharmacy doesn't stock it
    });
    const result = await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    assertStrictEquals(result.items[0].primaryTag, "out_of_stock");
    assertStrictEquals(result.items[0].hasGenericAlternative, false);
    assertStrictEquals(result.overallStatus, "needs_attention");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — under_order when out of stock but supplier order pending",
  async fn() {
    const pending = new Map<string, { expectedRestockDate: string | null }>();
    pending.set("3400930000000|CIP", { expectedRestockDate: "2026-05-20" });
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [fakeStock({ quantityAvailable: 0 })],
      pendingSupplierInfo: pending,
    });
    const result = await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    assertStrictEquals(result.items[0].primaryTag, "under_order");
    assertStrictEquals(result.items[0].expectedRestockDate, "2026-05-20");
    assertStrictEquals(result.items[0].hasPendingSupplierOrder, true);
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — discontinued_or_unavailable overrides stale on-hand qty",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [
        fakeStock({
          quantityAvailable: 50,
          availabilityStatus: "not_stocked_anymore" as MedicationAvailabilityStatus,
        }),
      ],
    });
    const result = await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    assertStrictEquals(result.items[0].primaryTag, "discontinued_or_unavailable");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — generic_available tag co-occurs with out_of_stock primary",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem({ genericGroupCode: "GRP-AMOX-500" })],
      exactStock: [], // exact: out
      genericAlternatives: [
        fakeStock({
          id: "alt-1",
          medicationCode: "ALT-1",
          medicationName: "Amoxicillin Generic 500mg",
          genericGroupCode: "GRP-AMOX-500",
          quantityAvailable: 80,
        }),
      ],
    });
    const result = await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    assertStrictEquals(result.items[0].primaryTag, "out_of_stock");
    assertStrictEquals(result.items[0].hasGenericAlternative, true);
    assertEquals(result.items[0].tags, ["out_of_stock", "generic_available"]);
    assertEquals(result.items[0].genericAlternatives.length, 1);
    assertStrictEquals(
      result.items[0].genericAlternatives[0].medicationName,
      "Amoxicillin Generic 500mg",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — low_stock when dispensing would drop below reorderThreshold",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [fakeItem({ prescribedQuantity: 96 })],
      exactStock: [fakeStock({ quantityAvailable: 100, reorderThreshold: 5 })],
    });
    const result = await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    assertStrictEquals(result.items[0].primaryTag, "low_stock");
    // low_stock is still ready_to_assemble — we can fulfil the qty.
    assertStrictEquals(result.overallStatus, "ready_to_assemble");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — empty prescription items list ⇒ items=[], needs_attention",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [],
      exactStock: [],
    });
    const result = await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    assertEquals(result.items.length, 0);
    assertStrictEquals(result.overallStatus, "needs_attention");
    // No stock queries fired when there are no items
    assertEquals(calls.stockFindExact.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — multi-item prescription returns one entry per item, scoped to correct pharmacy",
  async fn() {
    const item1 = fakeItem({ id: ITEM_1_ID, medicationCode: "MED-1", genericGroupCode: "G-1" });
    const item2 = fakeItem({
      id: ITEM_2_ID,
      medicationCode: "MED-2",
      genericGroupCode: "G-2",
    });

    const { service, calls } = makeService({
      inbox: fakeInbox({ status: "accepted" }),
      rx: fakeRx(),
      items: [item1, item2],
      exactStock: [
        fakeStock({ medicationCode: "MED-1", quantityAvailable: 200 }),
        fakeStock({
          id: "stock-2",
          medicationCode: "MED-2",
          quantityAvailable: 0,
        }),
      ],
    });

    const result = await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    assertEquals(result.items.length, 2);
    assertStrictEquals(result.items[0].primaryTag, "in_stock");
    assertStrictEquals(result.items[1].primaryTag, "out_of_stock");
    assertStrictEquals(result.overallStatus, "needs_attention");

    // Stock repo was scoped to the pharmacist's pharmacy.
    assertStrictEquals(calls.stockFindExact[0].pharmacyId, PHARMACY_TENANT);
    assertEquals(calls.stockFindExact[0].codes.length, 2);
  },
});

// ---------------------------------------------------------------------------
// getPreparation
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "getPreparation — invalid UUID → 400 invalid_inbox_id",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () => service.getPreparation(PHARMACIST_ACTOR, "nope"),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_inbox_id");
  },
});

Deno.test({
  ...testOpts,
  name: "getPreparation — cross-pharmacy → 404 inbox_not_found",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({
        status: "preparing",
        pharmacyTenantId: OTHER_PHARMACY,
      }),
    });
    const err = await assertRejects(
      () => service.getPreparation(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "inbox_not_found");
  },
});

for (
  const badStatus of [
    "received",
    "accepted",
    "rejected",
    "ready",
    "dispensed",
    "cancelled",
  ] as const
) {
  Deno.test({
    ...testOpts,
    name: `getPreparation — inbox in "${badStatus}" → 409 invalid_inbox_status`,
    async fn() {
      const { service } = makeService({
        inbox: fakeInbox({ status: badStatus }),
      });
      const err = await assertRejects(
        () => service.getPreparation(PHARMACIST_ACTOR, INBOX_ID),
        PrescriptionServiceError,
      );
      assertEquals(err.status, 409);
      assertEquals(err.code, "invalid_inbox_status");
    },
  });
}

Deno.test({
  ...testOpts,
  name: "getPreparation — happy path while preparing returns live snapshot",
  async fn() {
    const { service, calls } = makeService({
      inbox: fakeInbox({
        status: "preparing",
        preparationStartedAt: "2026-05-13T03:00:00.000Z",
        preparationStartedByMembershipId: PHARMACIST_MEMBERSHIP,
      }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [fakeStock({ quantityAvailable: 0 })],
    });

    const result = await service.getPreparation(PHARMACIST_ACTOR, INBOX_ID);
    // No mutation in the GET path: no markPreparing call, no audit, no outbox.
    assertEquals(calls.inboxMarkPreparing.length, 0);
    assertEquals(calls.audit.length, 0);
    assertEquals(calls.outbox.length, 0);

    assertStrictEquals(result.inbox.status, "preparing");
    assertStrictEquals(result.items[0].primaryTag, "out_of_stock");
    assertStrictEquals(
      result.preparationStartedAt,
      "2026-05-13T03:00:00.000Z",
    );
    assertStrictEquals(
      result.preparationStartedByMembershipId,
      PHARMACIST_MEMBERSHIP,
    );
  },
});

// ---------------------------------------------------------------------------
// Refill linkage + secured refill hardening
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "startPreparation — refill-linked inbox returns securedRefill in summary",
  async fn() {
    const artifactId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const { service } = makeService({
      inbox: fakeInbox({
        status: "accepted",
        refillRequestId: REFILL_ID,
      }),
      rx: fakeRx(),
      items: [fakeItem()],
      exactStock: [fakeStock()],
      refill: {
        id: REFILL_ID,
        status: "approved",
        securedArtifactId: artifactId,
      },
      securedArtifact: {
        id: artifactId,
        status: "active",
        expiresAt: "2027-06-01",
      },
    });

    const result = await service.startPreparation(PHARMACIST_ACTOR, INBOX_ID);
    assertEquals(result.securedRefill?.refillRequestId, REFILL_ID);
    assertEquals(result.securedRefill?.securedArtifactId, artifactId);
    assertEquals(result.securedRefill?.artifactLifecycleStatus, "valid");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — rejected refill → 409 invalid_refill_status",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({
        status: "accepted",
        refillRequestId: REFILL_ID,
      }),
      rx: fakeRx(),
      refill: { id: REFILL_ID, status: "rejected" },
    });
    const err = await assertRejects(
      () => service.startPreparation(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "invalid_refill_status");
  },
});

Deno.test({
  ...testOpts,
  name: "startPreparation — expired secured refill artifact → 409 secured_refill_not_valid",
  async fn() {
    const artifactId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const { service } = makeService({
      inbox: fakeInbox({
        status: "accepted",
        refillRequestId: REFILL_ID,
      }),
      rx: fakeRx(),
      refill: {
        id: REFILL_ID,
        status: "approved",
        securedArtifactId: artifactId,
      },
      securedArtifact: {
        id: artifactId,
        status: "active",
        expiresAt: "2020-01-01",
      },
    });
    const err = await assertRejects(
      () => service.startPreparation(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "secured_refill_not_valid");
  },
});

Deno.test({
  ...testOpts,
  name: "getPreparation — cross-pharmacy refill inbox → 404",
  async fn() {
    const { service } = makeService({
      inbox: fakeInbox({
        status: "preparing",
        pharmacyTenantId: OTHER_PHARMACY,
        refillRequestId: REFILL_ID,
      }),
    });
    const err = await assertRejects(
      () => service.getPreparation(PHARMACIST_ACTOR, INBOX_ID),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "inbox_not_found");
  },
});
