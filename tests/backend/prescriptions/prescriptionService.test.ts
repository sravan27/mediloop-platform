/**
 * Unit tests for `PrescriptionService` — Phase 2 PR 1 drafting flow,
 * extended in Phase 2 PR 3 for transactional createDraft semantics.
 *
 * Tests stub the three side-effecting dependencies (repository, outbox,
 * audit) plus the `withTransaction` runner, and assert:
 *   - validation rejects bad payloads with the right HTTP status / code
 *   - happy-path createDraft persists the row, appends an outbox event,
 *     and writes an audit-log entry — all inside the same tx callback
 *   - PR 3: outbox failure now ROLLS BACK the prescription (no more silent
 *     swallow) — caller sees the error
 *   - PR 3: audit failure inside the tx also rolls back
 *   - addItem and updateDraft enforce tenant + prescriber ownership and
 *     refuse to mutate non-editable statuses
 */

import {
  assertEquals,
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
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

let prescriberAccessStubRestore: (() => void) | null = null;
function installPrescriberPatientAccessStub(allowed: boolean): void {
  prescriberAccessStubRestore?.();
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as {
    query: (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Record<string, unknown>[] }>;
  }).query = (sql, params) => {
    if (sql.includes("doctor_patient_connections")) {
      return Promise.resolve({ rows: allowed ? [{ ok: 1 }] : [] });
    }
    return original(sql, params);
  };
  prescriberAccessStubRestore = () => {
    (postgresService as unknown as { query: typeof original }).query =
      original;
    prescriberAccessStubRestore = null;
  };
}

// ---------------------------------------------------------------------------
// Test doubles
// ---------------------------------------------------------------------------

function fakeRx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: "11111111-1111-1111-8111-111111111111",
    countryCode: "FR",
    patientId: "22222222-2222-2222-8222-222222222222",
    animalId: null,
    prescriberUserId: "33333333-3333-3333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: "55555555-5555-5555-8555-555555555555",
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
    prescriptionId: "11111111-1111-1111-8111-111111111111",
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

interface RepoCalls {
  createDraft: unknown[];
  findById: string[];
  findItemById: string[];
  addItem: unknown[];
  updateItem: { itemId: string; prescriptionId: string; patch: unknown }[];
  updateDraft: { id: string; patch: unknown }[];
}
interface OutboxCalls {
  appendEvent: unknown[];
}
interface AuditCalls {
  log: unknown[];
}

function makeService(opts: {
  rxRow?: Prescription | null;
  itemRow?: PrescriptionItem | null;
  updatedItemRow?: PrescriptionItem | null;
  updatedRow?: Prescription | null;
  outboxThrows?: boolean;
  auditThrows?: boolean;
  patientAccessAllowed?: boolean;
} = {}): {
  service: PrescriptionService;
  calls: {
    repo: RepoCalls;
    outbox: OutboxCalls;
    audit: AuditCalls;
    tx: { started: number; committed: number; rolledBack: number };
  };
} {
  const calls = {
    repo: {
      createDraft: [] as unknown[],
      findById: [] as string[],
      findItemById: [] as string[],
      addItem: [] as unknown[],
      updateItem: [] as { itemId: string; prescriptionId: string; patch: unknown }[],
      updateDraft: [] as { id: string; patch: unknown }[],
    },
    outbox: { appendEvent: [] as unknown[] },
    audit: { log: [] as unknown[] },
    tx: { started: 0, committed: 0, rolledBack: 0 },
  };

  const repo = {
    createDraft: (input: unknown) => {
      calls.repo.createDraft.push(input);
      return Promise.resolve(opts.rxRow ?? fakeRx());
    },
    findById: (id: string) => {
      calls.repo.findById.push(id);
      return Promise.resolve(opts.rxRow ?? null);
    },
    findItemById: (id: string) => {
      calls.repo.findItemById.push(id);
      return Promise.resolve(opts.itemRow ?? fakeItem());
    },
    addItem: (input: unknown) => {
      calls.repo.addItem.push(input);
      return Promise.resolve(opts.itemRow ?? fakeItem());
    },
    updateItem: (
      itemId: string,
      prescriptionId: string,
      patch: unknown,
    ) => {
      calls.repo.updateItem.push({ itemId, prescriptionId, patch });
      if (opts.updatedItemRow === null) return Promise.resolve(null);
      return Promise.resolve(
        opts.updatedItemRow ?? {
          ...(opts.itemRow ?? fakeItem()),
          ...(patch as Partial<PrescriptionItem>),
        },
      );
    },
    updateDraft: (id: string, patch: unknown) => {
      calls.repo.updateDraft.push({ id, patch });
      return Promise.resolve(opts.updatedRow ?? opts.rxRow ?? null);
    },
  } as unknown as ConstructorParameters<typeof PrescriptionService>[0];

  const outbox = {
    appendEvent: (input: unknown) => {
      calls.outbox.appendEvent.push(input);
      if (opts.outboxThrows) {
        return Promise.reject(new Error("outbox boom"));
      }
      return Promise.resolve({ id: "outbox-row-id" });
    },
  } as unknown as ConstructorParameters<typeof PrescriptionService>[1];

  const auditFn = (input: unknown) => {
    calls.audit.log.push(input);
    if (opts.auditThrows) {
      return Promise.reject(new Error("audit boom"));
    }
    return Promise.resolve();
  };

  // Passthrough transaction runner: records start/commit/rollback and runs
  // the callback synchronously without ever talking to Postgres.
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

  const service = new PrescriptionService(
    repo,
    outbox,
    auditFn as never,
    txRunner,
  );

  installPrescriberPatientAccessStub(opts.patientAccessAllowed !== false);

  return { service, calls };
}

const DOCTOR_ACTOR: PrescriptionActor = {
  userId: "33333333-3333-3333-8333-333333333333",
  role: "doctor",
  tenantId: "44444444-4444-4444-8444-444444444444",
  membershipId: "55555555-5555-5555-8555-555555555555",
  ipAddress: "127.0.0.1",
  userAgent: "test",
  requestId: "req-1",
};

// ---------------------------------------------------------------------------
// createDraft
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "createDraft — persists row + appends outbox + writes audit on happy path",
  async fn() {
    const { service, calls } = makeService();
    const rx = await service.createDraft(DOCTOR_ACTOR, {
      countryCode: "FR",
      patientId: "22222222-2222-2222-8222-222222222222",
      prescriptionType: "normal",
      recurrenceType: "one_off",
      clinicalContext: "Acute pharyngitis",
    });

    assertEquals(rx.id, "11111111-1111-1111-8111-111111111111");
    assertEquals(calls.repo.createDraft.length, 1);
    assertEquals(calls.outbox.appendEvent.length, 1);
    assertEquals(calls.audit.log.length, 1);

    const draftInput = calls.repo.createDraft[0] as {
      professionalTenantId: string;
      createdByMembershipId: string | null;
      prescriberUserId: string;
      prescriberType: string;
    };
    assertEquals(draftInput.professionalTenantId, DOCTOR_ACTOR.tenantId);
    assertEquals(draftInput.createdByMembershipId, DOCTOR_ACTOR.membershipId);
    assertEquals(draftInput.prescriberUserId, DOCTOR_ACTOR.userId);
    assertEquals(draftInput.prescriberType, "doctor");

    const event = calls.outbox.appendEvent[0] as {
      eventType: string;
      aggregateType: string;
      tenantId: string;
    };
    assertEquals(event.eventType, "prescription.draft_created");
    assertEquals(event.aggregateType, "prescription");
    assertEquals(event.tenantId, DOCTOR_ACTOR.tenantId);

    const audit = calls.audit.log[0] as {
      action: string;
      prescriptionId: string;
      actorTenantId: string;
      actorRole: string;
    };
    assertEquals(audit.action, "create");
    assertEquals(audit.prescriptionId, rx.id);
    assertEquals(audit.actorTenantId, DOCTOR_ACTOR.tenantId);
    assertEquals(audit.actorRole, "doctor");
    const auditMeta = calls.audit.log[0] as { metadata?: Record<string, unknown> };
    assertEquals(auditMeta.metadata?.selectedPatientId, rx.patientId);
  },
});

Deno.test({
  ...testOpts,
  name: "createDraft — rejects patient without prescriber access (403)",
  async fn() {
    const { service } = makeService({ patientAccessAllowed: false });
    const err = await assertRejects(
      () =>
        service.createDraft(DOCTOR_ACTOR, {
          countryCode: "FR",
          patientId: "22222222-2222-4222-8222-222222222222",
          prescriptionType: "normal",
          recurrenceType: "one_off",
        }),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "patient_not_accessible");
  },
});

Deno.test({
  ...testOpts,
  name: "createDraft — rejects non-prescriber role with 403",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () =>
        service.createDraft(
          { ...DOCTOR_ACTOR, role: "patient" },
          {
            countryCode: "FR",
            patientId: "22222222-2222-2222-8222-222222222222",
            prescriptionType: "normal",
            recurrenceType: "one_off",
          },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "role_cannot_prescribe");
  },
});

Deno.test({
  ...testOpts,
  name: "createDraft — rejects when activeContext fields are missing (403)",
  async fn() {
    const { service } = makeService();
    const err = await assertRejects(
      () =>
        service.createDraft(
          { ...DOCTOR_ACTOR, tenantId: "", membershipId: "" },
          {
            countryCode: "FR",
            patientId: "22222222-2222-2222-8222-222222222222",
            prescriptionType: "normal",
            recurrenceType: "one_off",
          },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "missing_active_context");
  },
});

Deno.test({
  ...testOpts,
  name: "createDraft — vet without animal_id is 400; doctor with animal_id is 400",
  async fn() {
    const { service } = makeService();

    const vetMissingAnimal = await assertRejects(
      () =>
        service.createDraft(
          { ...DOCTOR_ACTOR, role: "veterinarian" },
          {
            countryCode: "FR",
            patientId: "22222222-2222-2222-8222-222222222222",
            prescriptionType: "normal",
            recurrenceType: "one_off",
          },
        ),
      PrescriptionServiceError,
    );
    assertEquals(vetMissingAnimal.status, 400);
    assertEquals(vetMissingAnimal.code, "vet_requires_animal");

    const doctorWithAnimal = await assertRejects(
      () =>
        service.createDraft(DOCTOR_ACTOR, {
          countryCode: "FR",
          patientId: "22222222-2222-2222-8222-222222222222",
          animalId: "77777777-7777-4777-8777-777777777777",
          prescriptionType: "normal",
          recurrenceType: "one_off",
        }),
      PrescriptionServiceError,
    );
    assertEquals(doctorWithAnimal.status, 400);
    assertEquals(doctorWithAnimal.code, "non_vet_with_animal");
  },
});

Deno.test({
  ...testOpts,
  name: "createDraft — bad uuids / enums / countryCode return 400",
  async fn() {
    const { service } = makeService();

    const badCountry = await assertRejects(
      () =>
        service.createDraft(DOCTOR_ACTOR, {
          countryCode: "ZZ" as never,
          patientId: "22222222-2222-2222-8222-222222222222",
          prescriptionType: "normal",
          recurrenceType: "one_off",
        }),
      PrescriptionServiceError,
    );
    assertEquals(badCountry.code, "invalid_country_code");

    const badPatient = await assertRejects(
      () =>
        service.createDraft(DOCTOR_ACTOR, {
          countryCode: "FR",
          patientId: "not-a-uuid",
          prescriptionType: "normal",
          recurrenceType: "one_off",
        }),
      PrescriptionServiceError,
    );
    assertEquals(badPatient.code, "invalid_patient_id");

    const badType = await assertRejects(
      () =>
        service.createDraft(DOCTOR_ACTOR, {
          countryCode: "FR",
          patientId: "22222222-2222-2222-8222-222222222222",
          prescriptionType: "bogus" as never,
          recurrenceType: "one_off",
        }),
      PrescriptionServiceError,
    );
    assertEquals(badType.code, "invalid_prescription_type");
  },
});

Deno.test({
  ...testOpts,
  name:
    "createDraft — PR 3: outbox failure rolls the prescription back (no silent swallow)",
  async fn() {
    const { service, calls } = makeService({ outboxThrows: true });

    // Silence the rollback's expected console output.
    const origError = console.error;
    console.error = () => {};
    try {
      await assertRejects(
        () =>
          service.createDraft(DOCTOR_ACTOR, {
            countryCode: "FR",
            patientId: "22222222-2222-2222-8222-222222222222",
            prescriptionType: "normal",
            recurrenceType: "one_off",
          }),
        Error,
        "outbox boom",
      );
    } finally {
      console.error = origError;
    }

    // Prescription row was attempted INSIDE the tx; tx rolled back so
    // observers see no commit, no audit row.
    assertEquals(calls.repo.createDraft.length, 1);
    assertEquals(calls.outbox.appendEvent.length, 1);
    assertEquals(
      calls.audit.log.length,
      0,
      "audit MUST NOT fire after outbox failure — the tx is rolled back before audit runs",
    );
    assertEquals(calls.tx.started, 1);
    assertEquals(calls.tx.committed, 0);
    assertEquals(calls.tx.rolledBack, 1);
  },
});

Deno.test({
  ...testOpts,
  name:
    "createDraft — PR 3: audit failure inside the tx also rolls back (compliance)",
  async fn() {
    const { service, calls } = makeService({ auditThrows: true });

    const origError = console.error;
    console.error = () => {};
    try {
      await assertRejects(
        () =>
          service.createDraft(DOCTOR_ACTOR, {
            countryCode: "FR",
            patientId: "22222222-2222-2222-8222-222222222222",
            prescriptionType: "normal",
            recurrenceType: "one_off",
          }),
        Error,
        "audit boom",
      );
    } finally {
      console.error = origError;
    }

    // All three writes were attempted; tx rolled back so none committed.
    assertEquals(calls.repo.createDraft.length, 1);
    assertEquals(calls.outbox.appendEvent.length, 1);
    assertEquals(calls.audit.log.length, 1);
    assertEquals(calls.tx.committed, 0);
    assertEquals(calls.tx.rolledBack, 1);
  },
});

Deno.test({
  ...testOpts,
  name:
    "createDraft — PR 3: happy path wraps the three writes in a single tx",
  async fn() {
    const { service, calls } = makeService();
    await service.createDraft(DOCTOR_ACTOR, {
      countryCode: "FR",
      patientId: "22222222-2222-2222-8222-222222222222",
      prescriptionType: "normal",
      recurrenceType: "one_off",
    });
    assertEquals(calls.tx.started, 1);
    assertEquals(calls.tx.committed, 1);
    assertEquals(calls.tx.rolledBack, 0);
  },
});

// ---------------------------------------------------------------------------
// addItem
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "addItem — happy path persists item + writes audit (no outbox event)",
  async fn() {
    const { service, calls } = makeService({ rxRow: fakeRx() });
    const item = await service.addItem(
      DOCTOR_ACTOR,
      "11111111-1111-1111-8111-111111111111",
      {
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP",
        medicationName: "Amoxicillin 500mg",
        prescribedQuantity: 60,
        unit: "capsule",
      },
    );
    assertEquals(item.id, "66666666-6666-4666-8666-666666666666");
    assertEquals(calls.repo.addItem.length, 1);
    assertEquals(calls.outbox.appendEvent.length, 0);
    assertEquals(calls.audit.log.length, 1);

    const audit = calls.audit.log[0] as {
      action: string;
      purpose: string;
      prescriptionId: string;
    };
    assertEquals(audit.action, "update");
    assertEquals(audit.purpose, "prescription.draft_item_added");
    assertEquals(audit.prescriptionId, "11111111-1111-1111-8111-111111111111");
  },
});

Deno.test({
  ...testOpts,
  name: "addItem — 404 when prescription does not exist",
  async fn() {
    const { service } = makeService({ rxRow: null });
    const err = await assertRejects(
      () =>
        service.addItem(
          DOCTOR_ACTOR,
          "11111111-1111-1111-8111-111111111111",
          {
            medicationCode: "X",
            medicationCodeSystem: "CIP",
            medicationName: "X",
            prescribedQuantity: 1,
            unit: "x",
          },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 404);
    assertEquals(err.code, "prescription_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "addItem — 403 when prescription belongs to another tenant",
  async fn() {
    const { service } = makeService({
      rxRow: fakeRx({
        professionalTenantId: "99999999-9999-4999-8999-999999999999",
      }),
    });
    const err = await assertRejects(
      () =>
        service.addItem(
          DOCTOR_ACTOR,
          "11111111-1111-1111-8111-111111111111",
          {
            medicationCode: "X",
            medicationCodeSystem: "CIP",
            medicationName: "X",
            prescribedQuantity: 1,
            unit: "x",
          },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "tenant_mismatch");
  },
});

Deno.test({
  ...testOpts,
  name: "addItem — 409 when prescription is no longer editable",
  async fn() {
    const { service } = makeService({ rxRow: fakeRx({ status: "signed" }) });
    const err = await assertRejects(
      () =>
        service.addItem(
          DOCTOR_ACTOR,
          "11111111-1111-1111-8111-111111111111",
          {
            medicationCode: "X",
            medicationCodeSystem: "CIP",
            medicationName: "X",
            prescribedQuantity: 1,
            unit: "x",
          },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "prescription_not_editable");
  },
});

Deno.test({
  ...testOpts,
  name: "addItem — rejects invalid body fields (400)",
  async fn() {
    const { service } = makeService({ rxRow: fakeRx() });
    const badQty = await assertRejects(
      () =>
        service.addItem(
          DOCTOR_ACTOR,
          "11111111-1111-1111-8111-111111111111",
          {
            medicationCode: "X",
            medicationCodeSystem: "CIP",
            medicationName: "X",
            prescribedQuantity: 0,
            unit: "x",
          },
        ),
      PrescriptionServiceError,
    );
    assertEquals(badQty.status, 400);
    assertEquals(badQty.code, "invalid_prescribed_quantity");
  },
});

// ---------------------------------------------------------------------------
// updateDraft
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "updateDraft — patches editable fields and writes audit",
  async fn() {
    const updated = fakeRx({ clinicalContext: "updated context" });
    const { service, calls } = makeService({
      rxRow: fakeRx(),
      updatedRow: updated,
    });
    const rx = await service.updateDraft(
      DOCTOR_ACTOR,
      "11111111-1111-1111-8111-111111111111",
      { clinicalContext: "updated context" },
    );
    assertEquals(rx.clinicalContext, "updated context");
    assertEquals(calls.repo.updateDraft.length, 1);
    const call = calls.repo.updateDraft[0];
    assertEquals(call.id, "11111111-1111-1111-8111-111111111111");
    assertEquals(
      (call.patch as { clinicalContext?: string | null }).clinicalContext,
      "updated context",
    );

    const audit = calls.audit.log[0] as {
      purpose: string;
      metadata: { patchedFields: string[] };
    };
    assertEquals(audit.purpose, "prescription.draft_updated");
    assertEquals(audit.metadata.patchedFields, ["clinicalContext"]);
  },
});

Deno.test({
  ...testOpts,
  name: "updateDraft — cancellation stamps cancelled_at and flips status",
  async fn() {
    const cancelled = fakeRx({
      status: "cancelled",
      cancellationReason: "Patient request",
      cancelledAt: "2026-05-13T01:00:00.000Z",
    });
    const { service, calls } = makeService({
      rxRow: fakeRx(),
      updatedRow: cancelled,
    });
    const rx = await service.updateDraft(
      DOCTOR_ACTOR,
      "11111111-1111-1111-8111-111111111111",
      { cancellationReason: "Patient request" },
    );
    assertEquals(rx.status, "cancelled");
    assertEquals(rx.cancellationReason, "Patient request");

    const patch = (calls.repo.updateDraft[0].patch) as {
      status: string;
      cancellationReason: string;
      cancelledAt: string;
    };
    assertEquals(patch.status, "cancelled");
    assertEquals(patch.cancellationReason, "Patient request");
    assertEquals(typeof patch.cancelledAt, "string");

    const audit = calls.audit.log[0] as { purpose: string };
    assertEquals(audit.purpose, "prescription.draft_cancelled");
  },
});

Deno.test({
  ...testOpts,
  name: "updateDraft — 403 when actor is not the originating prescriber",
  async fn() {
    const { service } = makeService({
      rxRow: fakeRx({
        prescriberUserId: "88888888-8888-4888-8888-888888888888",
      }),
    });
    const err = await assertRejects(
      () =>
        service.updateDraft(
          DOCTOR_ACTOR,
          "11111111-1111-1111-8111-111111111111",
          { clinicalContext: "should not be written" },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "not_prescriber");
  },
});

Deno.test({
  ...testOpts,
  name: "updateDraft — rejects bad enum values (400)",
  async fn() {
    const { service } = makeService({ rxRow: fakeRx() });
    const err = await assertRejects(
      () =>
        service.updateDraft(
          DOCTOR_ACTOR,
          "11111111-1111-1111-8111-111111111111",
          { recurrenceType: "every_two_weeks" } as never,
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 400);
    assertEquals(err.code, "invalid_recurrence_type");
  },
});

// ---------------------------------------------------------------------------
// updateItem
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "updateItem — happy path patches item and writes draft_item_updated audit",
  async fn() {
    const item = fakeItem();
    const updated = fakeItem({
      prescribedQuantity: 90,
      structuredDosage: {
        schemaVersion: 1,
        dose: { quantity: 1, unit: "tablet" },
        frequency: { type: "daily_count", count: 2 },
      },
    });
    const { service, calls } = makeService({
      rxRow: fakeRx(),
      itemRow: item,
      updatedItemRow: updated,
    });
    const result = await service.updateItem(
      DOCTOR_ACTOR,
      "11111111-1111-1111-8111-111111111111",
      item.id,
      {
        prescribedQuantity: 90,
        structuredDosage: {
          schemaVersion: 1,
          dose: { quantity: 1, unit: "tablet" },
          frequency: { type: "daily_count", count: 2 },
        },
      },
    );
    assertEquals(result.prescribedQuantity, 90);
    assertEquals(calls.repo.updateItem.length, 1);
    const audit = calls.audit.log[0] as { purpose: string };
    assertEquals(audit.purpose, "prescription.draft_item_updated");
  },
});

Deno.test({
  ...testOpts,
  name: "updateItem — 409 when prescription is signed",
  async fn() {
    const { service } = makeService({
      rxRow: fakeRx({ status: "signed" }),
      itemRow: fakeItem(),
    });
    const err = await assertRejects(
      () =>
        service.updateItem(
          DOCTOR_ACTOR,
          "11111111-1111-1111-8111-111111111111",
          "66666666-6666-4666-8666-666666666666",
          { prescribedQuantity: 10 },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 409);
    assertEquals(err.code, "prescription_not_editable");
  },
});

Deno.test({
  ...testOpts,
  name: "updateItem — 403 when prescription belongs to another tenant",
  async fn() {
    const { service } = makeService({
      rxRow: fakeRx({
        professionalTenantId: "99999999-9999-4999-8999-999999999999",
      }),
      itemRow: fakeItem(),
    });
    const err = await assertRejects(
      () =>
        service.updateItem(
          DOCTOR_ACTOR,
          "11111111-1111-1111-8111-111111111111",
          "66666666-6666-4666-8666-666666666666",
          { prescribedQuantity: 10 },
        ),
      PrescriptionServiceError,
    );
    assertEquals(err.status, 403);
    assertEquals(err.code, "tenant_mismatch");
  },
});
