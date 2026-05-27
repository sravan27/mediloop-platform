/**
 * Unit tests for `PrescriptionService.validate` + `PrescriptionService.sign`
 * — Phase 2 PR 2 clinical validation + signing.
 *
 * Test doubles cover: prescription repository, snapshot repository, outbox
 * repository, audit-log writer, and `withTransaction`. We assert:
 *
 *   - happy-path `validate`: flips status, appends `prescription.validated`
 *     outbox event, writes audit row, transaction commits exactly once
 *   - happy-path `sign`: flips status + stamps signed_at, inserts the
 *     snapshot with a 64-char hash, appends `prescription.signed` event,
 *     writes audit row, transaction commits exactly once
 *   - validation requires draft status (409 with code
 *     `invalid_status_transition`)
 *   - sign requires clinically_validated status (409)
 *   - both refuse non-prescriber roles (403 `role_cannot_prescribe`)
 *   - both refuse wrong tenant (403 `tenant_mismatch`)
 *   - both refuse wrong prescriber (403 `not_prescriber`)
 *   - both refuse missing active context (403 `missing_active_context`)
 *   - both refuse prescriptions with no items (409)
 *   - both refuse unknown prescription id (404)
 *   - both refuse non-UUID id (400)
 *   - concurrent race: `markValidated` / `markSigned` returning null is
 *     surfaced as 409 `concurrent_status_change`
 *   - snapshot persisted in `sign` carries the same `signedAt` as the
 *     row (no drift between tx writes)
 *   - audit-log failure inside `sign` rolls back the snapshot insert
 *     (no committed snapshot when audit fails)
 */

import {
  assertEquals,
  assertMatch,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  type PrescriptionActor,
  PrescriptionService,
  type WithTransactionFn,
} from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  Prescription,
  PrescriptionItem,
  PrescriptionSignedSnapshot,
  PrescriptionStatus,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------
function fakeRx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    countryCode: "FR",
    patientId: "22222222-2222-4222-8222-222222222222",
    animalId: null,
    prescriberUserId: "33333333-3333-4333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: "55555555-5555-4555-8555-555555555555",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "draft",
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
    signedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeItem(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: "66666666-6666-4666-8666-666666666666",
    prescriptionId: "11111111-1111-4111-8111-111111111111",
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

const DOCTOR_ACTOR: PrescriptionActor = {
  userId: "33333333-3333-4333-8333-333333333333",
  role: "doctor",
  tenantId: "44444444-4444-4444-8444-444444444444",
  membershipId: "55555555-5555-4555-8555-555555555555",
  ipAddress: "127.0.0.1",
  userAgent: "test",
  requestId: "req-1",
};

interface ServiceFixture {
  service: PrescriptionService;
  calls: {
    findById: string[];
    listItems: string[];
    markValidated: string[];
    markSigned: Array<{ id: string; signedAt: string }>;
    snapshotCreate: Array<{
      prescriptionId: string;
      signedAt: string;
      snapshotHash: string;
    }>;
    outbox: unknown[];
    audit: unknown[];
    tx: { started: number; committed: number; rolledBack: number };
  };
}

function makeService(opts: {
  rx?: Prescription | null;
  items?: PrescriptionItem[];
  /**
   * Returned by `markValidated` / `markSigned`. Defaults to a sensible
   * row derived from `rx`. Pass `null` to simulate a status-race miss.
   */
  markValidatedReturns?: Prescription | null;
  markSignedReturns?: Prescription | null;
  auditThrows?: boolean;
  snapshotThrows?: boolean;
} = {}): ServiceFixture {
  const calls: ServiceFixture["calls"] = {
    findById: [],
    listItems: [],
    markValidated: [],
    markSigned: [],
    snapshotCreate: [],
    outbox: [],
    audit: [],
    tx: { started: 0, committed: 0, rolledBack: 0 },
  };

  const repo = {
    findById: (id: string) => {
      calls.findById.push(id);
      return Promise.resolve(opts.rx === undefined ? null : opts.rx);
    },
    listItems: (id: string) => {
      calls.listItems.push(id);
      return Promise.resolve(opts.items ?? []);
    },
    markValidated: (id: string, _runner?: QueryRunner) => {
      calls.markValidated.push(id);
      const next = opts.markValidatedReturns === undefined
        ? (opts.rx ? { ...opts.rx, status: "clinically_validated" as PrescriptionStatus } : null)
        : opts.markValidatedReturns;
      return Promise.resolve(next);
    },
    markSigned: (id: string, signedAt: string, _runner?: QueryRunner) => {
      calls.markSigned.push({ id, signedAt });
      const next = opts.markSignedReturns === undefined
        ? (opts.rx
          ? { ...opts.rx, status: "signed" as PrescriptionStatus, signedAt }
          : null)
        : opts.markSignedReturns;
      return Promise.resolve(next);
    },
    // Unused in these tests but required by the type.
    createDraft: () => Promise.reject(new Error("not called in this test")),
    addItem: () => Promise.reject(new Error("not called in this test")),
    updateDraft: () => Promise.reject(new Error("not called in this test")),
  } as unknown as ConstructorParameters<typeof PrescriptionService>[0];

  const outbox = {
    appendEvent: (input: unknown) => {
      calls.outbox.push(input);
      return Promise.resolve({ id: "outbox-row-id" });
    },
  } as unknown as ConstructorParameters<typeof PrescriptionService>[1];

  const auditFn = (input: unknown) => {
    calls.audit.push(input);
    if (opts.auditThrows) {
      return Promise.reject(new Error("audit boom"));
    }
    return Promise.resolve();
  };

  const stubRunner: QueryRunner = {
    query: () => Promise.resolve({ rows: [] as Record<string, unknown>[] }),
  };
  const txRunner: WithTransactionFn = async (fn) => {
    calls.tx.started++;
    try {
      const result = await fn(stubRunner);
      calls.tx.committed++;
      return result;
    } catch (err) {
      calls.tx.rolledBack++;
      throw err;
    }
  };

  const snapshotRepo = {
    create: (input: {
      prescriptionId: string;
      signedAt: string;
      snapshotHash: string;
    }, _runner?: QueryRunner) => {
      calls.snapshotCreate.push({
        prescriptionId: input.prescriptionId,
        signedAt: input.signedAt,
        snapshotHash: input.snapshotHash,
      });
      if (opts.snapshotThrows) {
        return Promise.reject(new Error("snapshot boom"));
      }
      return Promise.resolve({
        id: "snap-1",
        ...input,
      } as unknown as PrescriptionSignedSnapshot);
    },
    findByPrescriptionId: () => Promise.resolve(null),
  } as unknown as ConstructorParameters<typeof PrescriptionService>[4];

  const service = new PrescriptionService(
    repo,
    outbox,
    auditFn as never,
    txRunner,
    snapshotRepo,
  );

  return { service, calls };
}

// ---------------------------------------------------------------------------
// validate — happy path
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "validate — flips draft → clinically_validated, appends outbox event, writes audit",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx({ status: "draft" }),
      items: [fakeItem()],
    });

    const rx = await service.validate(DOCTOR_ACTOR, fakeRx().id);

    assertEquals(rx.status, "clinically_validated");
    assertEquals(calls.markValidated, [fakeRx().id]);
    assertEquals(calls.outbox.length, 1);
    const evt = calls.outbox[0] as { eventType: string; payload: unknown };
    assertEquals(evt.eventType, "prescription.validated");
    const payload = evt.payload as {
      previousStatus: string;
      newStatus: string;
      itemCount: number;
    };
    assertEquals(payload.previousStatus, "draft");
    assertEquals(payload.newStatus, "clinically_validated");
    assertEquals(payload.itemCount, 1);

    assertEquals(calls.audit.length, 1);
    const audit = calls.audit[0] as { purpose: string; actorRole: string };
    assertEquals(audit.purpose, "prescription.validated");
    assertEquals(audit.actorRole, "doctor");

    assertEquals(calls.tx, { started: 1, committed: 1, rolledBack: 0 });

    // No snapshot for clinical validation.
    assertEquals(calls.snapshotCreate.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "validate — rejects when status is not draft (409)",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({ status: "clinically_validated" }),
      items: [fakeItem()],
    });
    const err = await assertRejects(
      () => service.validate(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "invalid_status_transition");
  },
});

Deno.test({
  ...testOpts,
  name: "validate — rejects when prescription has no items (409)",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({ status: "draft" }),
      items: [],
    });
    const err = await assertRejects(
      () => service.validate(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "no_items_to_validate");
  },
});

Deno.test({
  ...testOpts,
  name: "validate — rejects non-prescriber role (403 role_cannot_prescribe)",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({ status: "draft" }),
      items: [fakeItem()],
    });
    const err = await assertRejects(
      () =>
        service.validate(
          { ...DOCTOR_ACTOR, role: "pharmacist" },
          fakeRx().id,
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "role_cannot_prescribe");
  },
});

Deno.test({
  ...testOpts,
  name: "validate — wrong tenant is 403 tenant_mismatch",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({
        status: "draft",
        professionalTenantId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      }),
      items: [fakeItem()],
    });
    const err = await assertRejects(
      () => service.validate(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "tenant_mismatch");
  },
});

Deno.test({
  ...testOpts,
  name: "validate — different prescriber is 403 not_prescriber",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({
        status: "draft",
        prescriberUserId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      }),
      items: [fakeItem()],
    });
    const err = await assertRejects(
      () => service.validate(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "not_prescriber");
  },
});

Deno.test({
  ...testOpts,
  name: "validate — missing tenant/membership is 403 missing_active_context",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({ status: "draft" }),
      items: [fakeItem()],
    });
    const err = await assertRejects(
      () =>
        service.validate(
          { ...DOCTOR_ACTOR, tenantId: "", membershipId: "" },
          fakeRx().id,
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "missing_active_context");
  },
});

Deno.test({
  ...testOpts,
  name: "validate — non-UUID id is 400 invalid_prescription_id",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () => service.validate(DOCTOR_ACTOR, "not-a-uuid"),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_prescription_id");
  },
});

Deno.test({
  ...testOpts,
  name: "validate — unknown prescription is 404",
  async fn() {
    const { service } = makeService({ rx: null });
    const err = await assertRejects(
      () => service.validate(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "prescription_not_found");
  },
});

Deno.test({
  ...testOpts,
  name:
    "validate — concurrent status race is surfaced as 409 concurrent_status_change",
  async fn() {
    // Initial read sees draft. By the time markValidated runs, another
    // request has already moved it forward — repo returns null.
    const { service, calls } = makeService({
      rx: fakeRx({ status: "draft" }),
      items: [fakeItem()],
      markValidatedReturns: null,
    });
    const err = await assertRejects(
      () => service.validate(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "concurrent_status_change");
    assertEquals(calls.tx, { started: 1, committed: 0, rolledBack: 1 });
  },
});

// ---------------------------------------------------------------------------
// sign — happy path
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "sign — flips clinically_validated → signed, writes immutable snapshot + outbox + audit",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx({ status: "clinically_validated" }),
      items: [fakeItem()],
    });

    const before = Date.now();
    const rx = await service.sign(DOCTOR_ACTOR, fakeRx().id);
    const after = Date.now();

    assertEquals(rx.status, "signed");
    assertEquals(calls.markSigned.length, 1);
    const markSignedCall = calls.markSigned[0];
    assertEquals(markSignedCall.id, fakeRx().id);
    // signedAt must be a fresh ISO timestamp roughly equal to "now".
    assertMatch(
      markSignedCall.signedAt,
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );
    const stampedMs = new Date(markSignedCall.signedAt).getTime();
    assertEquals(
      stampedMs >= before && stampedMs <= after,
      true,
      `signedAt out of range: ${markSignedCall.signedAt}`,
    );

    // Snapshot insert: same prescription, same signedAt, valid 64-char hash.
    assertEquals(calls.snapshotCreate.length, 1);
    const snap = calls.snapshotCreate[0];
    assertEquals(snap.prescriptionId, fakeRx().id);
    assertEquals(snap.signedAt, markSignedCall.signedAt);
    assertMatch(snap.snapshotHash, /^[0-9a-f]{64}$/);

    // Outbox: prescription.signed with the same hash.
    assertEquals(calls.outbox.length, 1);
    const evt = calls.outbox[0] as {
      eventType: string;
      payload: { snapshotHash: string; signedAt: string };
    };
    assertEquals(evt.eventType, "prescription.signed");
    assertEquals(evt.payload.snapshotHash, snap.snapshotHash);
    assertEquals(evt.payload.signedAt, snap.signedAt);

    // Audit: prescription.signed
    assertEquals(calls.audit.length, 1);
    const audit = calls.audit[0] as { purpose: string };
    assertEquals(audit.purpose, "prescription.signed");

    assertEquals(calls.tx, { started: 1, committed: 1, rolledBack: 0 });
  },
});

Deno.test({
  ...testOpts,
  name: "sign — refuses status != clinically_validated (409)",
  async fn() {
    const cases: PrescriptionStatus[] = [
      "draft",
      "signed",
      "sent_to_pharmacy",
      "cancelled",
    ];
    for (const status of cases) {
      const { service } = makeService({
        rx: fakeRx({ status }),
        items: [fakeItem()],
      });
      const err = await assertRejects(
        () => service.sign(DOCTOR_ACTOR, fakeRx().id),
        PrescriptionServiceError,
      );
      assertEquals(err.status, 409, `status=${status} should 409`);
      assertEquals(err.code, "invalid_status_transition");
    }
  },
});

Deno.test({
  ...testOpts,
  name: "sign — refuses when prescription has no items (409 no_items_to_sign)",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({ status: "clinically_validated" }),
      items: [],
    });
    const err = await assertRejects(
      () => service.sign(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "no_items_to_sign");
  },
});

Deno.test({
  ...testOpts,
  name: "sign — refuses non-prescriber role (403 role_cannot_prescribe)",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({ status: "clinically_validated" }),
      items: [fakeItem()],
    });
    const err = await assertRejects(
      () =>
        service.sign(
          { ...DOCTOR_ACTOR, role: "patient" },
          fakeRx().id,
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "role_cannot_prescribe");
  },
});

Deno.test({
  ...testOpts,
  name: "sign — wrong tenant is 403 tenant_mismatch",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({
        status: "clinically_validated",
        professionalTenantId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      }),
      items: [fakeItem()],
    });
    const err = await assertRejects(
      () => service.sign(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "tenant_mismatch");
  },
});

Deno.test({
  ...testOpts,
  name: "sign — different prescriber is 403 not_prescriber",
  async fn() {
    const { service } = makeService({
      rx: fakeRx({
        status: "clinically_validated",
        prescriberUserId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      }),
      items: [fakeItem()],
    });
    const err = await assertRejects(
      () => service.sign(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "not_prescriber");
  },
});

Deno.test({
  ...testOpts,
  name: "sign — non-UUID id is 400 invalid_prescription_id",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () => service.sign(DOCTOR_ACTOR, "not-a-uuid"),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_prescription_id");
  },
});

Deno.test({
  ...testOpts,
  name: "sign — unknown prescription is 404",
  async fn() {
    const { service } = makeService({ rx: null });
    const err = await assertRejects(
      () => service.sign(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "prescription_not_found");
  },
});

Deno.test({
  ...testOpts,
  name:
    "sign — concurrent status race is surfaced as 409 concurrent_status_change",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx({ status: "clinically_validated" }),
      items: [fakeItem()],
      markSignedReturns: null,
    });
    const err = await assertRejects(
      () => service.sign(DOCTOR_ACTOR, fakeRx().id),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "concurrent_status_change");
    assertEquals(calls.tx, { started: 1, committed: 0, rolledBack: 1 });
    // We aborted before snapshot/outbox/audit got their turn.
    assertEquals(calls.snapshotCreate.length, 0);
    assertEquals(calls.outbox.length, 0);
    assertEquals(calls.audit.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "sign — audit failure inside the tx rolls back the entire transaction",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx({ status: "clinically_validated" }),
      items: [fakeItem()],
      auditThrows: true,
    });
    await assertRejects(
      () => service.sign(DOCTOR_ACTOR, fakeRx().id),
      Error,
      "audit boom",
    );
    assertEquals(calls.tx, { started: 1, committed: 0, rolledBack: 1 });
    // markSigned + snapshot + outbox all ran before audit failed; the
    // tx wrapper is what makes them logically not visible (in real life
    // the BEGIN/ROLLBACK undoes them at the DB layer).
    assertEquals(calls.markSigned.length, 1);
    assertEquals(calls.snapshotCreate.length, 1);
    assertEquals(calls.outbox.length, 1);
    assertEquals(calls.audit.length, 1);
  },
});

Deno.test({
  ...testOpts,
  name: "sign — snapshot failure (e.g. UNIQUE violation) rolls back",
  async fn() {
    const { service, calls } = makeService({
      rx: fakeRx({ status: "clinically_validated" }),
      items: [fakeItem()],
      snapshotThrows: true,
    });
    await assertRejects(
      () => service.sign(DOCTOR_ACTOR, fakeRx().id),
      Error,
      "snapshot boom",
    );
    assertEquals(calls.tx, { started: 1, committed: 0, rolledBack: 1 });
    assertEquals(calls.markSigned.length, 1);
    // Outbox + audit haven't run yet — snapshot is the first post-flip write.
    assertEquals(calls.outbox.length, 0);
    assertEquals(calls.audit.length, 0);
  },
});

// ---------------------------------------------------------------------------
// Cross-cutting: end-to-end draft→validated→signed sanity walk
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "validate → sign happy-path walk: status transitions are observable through the service",
  async fn() {
    // Round 1: validate.
    const { service: s1 } = makeService({
      rx: fakeRx({ status: "draft" }),
      items: [fakeItem()],
    });
    const validated = await s1.validate(DOCTOR_ACTOR, fakeRx().id);
    assertEquals(validated.status, "clinically_validated");

    // Round 2: sign with a fresh service that sees the validated row.
    const { service: s2 } = makeService({
      rx: fakeRx({ status: "clinically_validated" }),
      items: [fakeItem()],
    });
    const signed = await s2.sign(DOCTOR_ACTOR, fakeRx().id);
    assertEquals(signed.status, "signed");
    assertMatch(
      signed.signedAt ?? "",
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );
  },
});
