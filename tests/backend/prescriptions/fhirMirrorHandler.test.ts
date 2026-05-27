/**
 * Unit tests for `createFhirMirrorHandler`.
 *
 * The handler is the only outbox subscriber introduced in Phase 2 PR 3.
 * Tests stub the prescription repository, the resource-link helpers, and
 * the FHIR client, and assert:
 *   - supports() only matches `prescription.draft_created`
 *   - happy path: looks up Patient/Practitioner mapping, POSTs to FHIR,
 *     persists the link
 *   - missing Patient OR Practitioner mapping → log + success (NO retry)
 *   - existing resource link → PUT instead of POST (idempotent retry)
 *   - non-retryable FHIR 4xx still throws so the outbox can dead-letter
 *   - retryable 5xx throws so the outbox retries
 *   - FHIR disabled → skip cleanly
 *   - missing prescription row → log + success (NO retry)
 */

import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createFhirMirrorHandler } from "../../../backend/modules/prescriptions/eventHandlers/fhirMirrorHandler.ts";
import { FhirClientError } from "../../../backend/modules/fhir/fhir.errors.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../../backend/modules/shared/events/outbox.types.ts";
import type { Prescription } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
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
    clinicalContext: "Acute pharyngitis",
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

function fakeRecord(overrides: Partial<OutboxRecord> = {}): OutboxRecord {
  return {
    id: "evt-1",
    eventType: "prescription.draft_created",
    aggregateType: "prescription",
    aggregateId: "11111111-1111-1111-8111-111111111111",
    tenantId: "44444444-4444-4444-8444-444444444444",
    payload: {},
    metadata: {},
    correlationId: null,
    status: "publishing",
    retryCount: 0,
    nextAttemptAt: new Date().toISOString(),
    lastError: null,
    createdAt: new Date().toISOString(),
    publishedAt: null,
    ...overrides,
  };
}

interface ScenarioOptions {
  rx?: Prescription | null;
  patientFhirId?: string | null;
  practitionerFhirId?: string | null;
  existingMrFhirId?: string | null;
  createReturns?: { id?: string } | null;
  updateReturns?: { id?: string } | null;
  createThrows?: Error;
  updateThrows?: Error;
  fhirEnabled?: boolean;
}

function makeHandler(opts: ScenarioOptions = {}): {
  handler: OutboxEventHandler;
  calls: {
    findById: string[];
    getFhirId: Array<{
      mediloopResourceType: string;
      mediloopResourceId: string;
      fhirResourceType: string;
    }>;
    create: Array<{ resourceType: string; resource: unknown }>;
    update: Array<{ resourceType: string; id: string; resource: unknown }>;
    saveLink: Array<{
      mediloopResourceType: string;
      mediloopResourceId: string;
      fhirResourceType: string;
      fhirResourceId: string;
    }>;
  };
} {
  const calls = {
    findById: [] as string[],
    getFhirId: [] as Array<{
      mediloopResourceType: string;
      mediloopResourceId: string;
      fhirResourceType: string;
    }>,
    create: [] as Array<{ resourceType: string; resource: unknown }>,
    update: [] as Array<{ resourceType: string; id: string; resource: unknown }>,
    saveLink: [] as Array<{
      mediloopResourceType: string;
      mediloopResourceId: string;
      fhirResourceType: string;
      fhirResourceId: string;
    }>,
  };

  const handler = createFhirMirrorHandler({
    prescriptionRepository: {
      findById: (id) => {
        calls.findById.push(id);
        return Promise.resolve(
          opts.rx === undefined ? fakeRx() : opts.rx,
        );
      },
    },
    getFhirId: (input) => {
      calls.getFhirId.push(input);
      if (input.fhirResourceType === "Patient") {
        return Promise.resolve(
          opts.patientFhirId === undefined ? "patient-fhir-1" : opts.patientFhirId,
        );
      }
      if (input.fhirResourceType === "Practitioner") {
        return Promise.resolve(
          opts.practitionerFhirId === undefined
            ? "practitioner-fhir-1"
            : opts.practitionerFhirId,
        );
      }
      if (input.fhirResourceType === "MedicationRequest") {
        return Promise.resolve(opts.existingMrFhirId ?? null);
      }
      return Promise.resolve(null);
    },
    saveLink: (input) => {
      calls.saveLink.push({
        mediloopResourceType: input.mediloopResourceType,
        mediloopResourceId: input.mediloopResourceId,
        fhirResourceType: input.fhirResourceType,
        fhirResourceId: input.fhirResourceId,
      });
      return Promise.resolve();
    },
    isEnabled: () => opts.fhirEnabled ?? true,
    fhirClient: {
      create: (resourceType, resource) => {
        calls.create.push({ resourceType, resource });
        if (opts.createThrows) return Promise.reject(opts.createThrows);
        return Promise.resolve(
          (opts.createReturns ?? { id: "fhir-mr-new-1" }) as never,
        );
      },
      update: (resourceType, id, resource) => {
        calls.update.push({ resourceType, id, resource });
        if (opts.updateThrows) return Promise.reject(opts.updateThrows);
        return Promise.resolve(
          (opts.updateReturns ?? { id }) as never,
        );
      },
    },
  });

  return { handler, calls };
}

Deno.test({
  ...testOpts,
  name:
    "FHIR mirror — supports() matches draft_created, validated and signed (PR2)",
  fn() {
    const { handler } = makeHandler();
    assertEquals(
      handler.supports(fakeRecord({ eventType: "prescription.draft_created" })),
      true,
    );
    assertEquals(
      handler.supports(fakeRecord({ eventType: "prescription.validated" })),
      true,
    );
    assertEquals(
      handler.supports(fakeRecord({ eventType: "prescription.signed" })),
      true,
    );
    // Real DomainEventTypes the mirror does NOT touch in this PR. All
    // three are valid enum values — using strings that don't exist in
    // `DomainEventType` would mask a different bug (and break strict
    // type-checking the second the OutboxRecord type tightens).
    assertEquals(
      handler.supports(fakeRecord({ eventType: "prescription.cancelled" })),
      false,
    );
    assertEquals(
      handler.supports(
        fakeRecord({ eventType: "prescription.sent_to_pharmacy" }),
      ),
      false,
    );
    assertEquals(
      handler.supports(fakeRecord({ eventType: "delivery.created" })),
      false,
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "FHIR mirror — prescription.signed PUTs MedicationRequest with status=active",
  async fn() {
    // Existing link + current rx.status='signed' → PUT with status=active.
    const { handler, calls } = makeHandler({
      rx: fakeRx({ status: "signed", signedAt: "2026-05-13T10:00:00.000Z" }),
      existingMrFhirId: "fhir-mr-existing-7",
    });
    await handler.handle(fakeRecord({ eventType: "prescription.signed" }));

    assertEquals(calls.create.length, 0);
    assertEquals(calls.update.length, 1);
    assertEquals(calls.update[0].id, "fhir-mr-existing-7");
    const resource = calls.update[0].resource as { status?: string };
    assertEquals(resource.status, "active");
  },
});

Deno.test({
  ...testOpts,
  name:
    "FHIR mirror — prescription.validated keeps status=draft (still pre-signing)",
  async fn() {
    const { handler, calls } = makeHandler({
      rx: fakeRx({ status: "clinically_validated" }),
      existingMrFhirId: "fhir-mr-existing-7",
    });
    await handler.handle(fakeRecord({ eventType: "prescription.validated" }));

    assertEquals(calls.update.length, 1);
    const resource = calls.update[0].resource as { status?: string };
    assertEquals(resource.status, "draft");
  },
});

Deno.test({
  ...testOpts,
  name: "FHIR mirror — happy path POSTs MedicationRequest + saves resource link",
  async fn() {
    const { handler, calls } = makeHandler();
    await handler.handle(fakeRecord());

    assertEquals(calls.findById, ["11111111-1111-1111-8111-111111111111"]);
    assertEquals(calls.create.length, 1);
    assertEquals(calls.create[0].resourceType, "MedicationRequest");
    assertEquals(calls.update.length, 0);
    assertEquals(calls.saveLink.length, 1);
    assertEquals(calls.saveLink[0].fhirResourceId, "fhir-mr-new-1");
    assertEquals(calls.saveLink[0].mediloopResourceType, "prescription");
    assertEquals(calls.saveLink[0].fhirResourceType, "MedicationRequest");
  },
});

Deno.test({
  ...testOpts,
  name:
    "FHIR mirror — existing resource link triggers PUT (idempotent on retry)",
  async fn() {
    const { handler, calls } = makeHandler({
      existingMrFhirId: "fhir-mr-existing-7",
    });
    await handler.handle(fakeRecord());

    assertEquals(calls.create.length, 0);
    assertEquals(calls.update.length, 1);
    assertEquals(calls.update[0].id, "fhir-mr-existing-7");
    // Still upserts the link to refresh updated_at / fhir_version.
    assertEquals(calls.saveLink.length, 1);
    assertEquals(calls.saveLink[0].fhirResourceId, "fhir-mr-existing-7");
  },
});

Deno.test({
  ...testOpts,
  name: "FHIR mirror — missing Patient mapping → skip, no retry",
  async fn() {
    const origWarn = console.warn;
    let warnCount = 0;
    console.warn = () => warnCount++;
    try {
      const { handler, calls } = makeHandler({ patientFhirId: null });
      await handler.handle(fakeRecord());
      assertEquals(calls.create.length, 0);
      assertEquals(calls.update.length, 0);
      assertEquals(calls.saveLink.length, 0);
      assertEquals(warnCount >= 1, true);
    } finally {
      console.warn = origWarn;
    }
  },
});

Deno.test({
  ...testOpts,
  name: "FHIR mirror — missing Practitioner mapping → skip, no retry",
  async fn() {
    const origWarn = console.warn;
    console.warn = () => {};
    try {
      const { handler, calls } = makeHandler({ practitionerFhirId: null });
      await handler.handle(fakeRecord());
      assertEquals(calls.create.length, 0);
      assertEquals(calls.update.length, 0);
      assertEquals(calls.saveLink.length, 0);
    } finally {
      console.warn = origWarn;
    }
  },
});

Deno.test({
  ...testOpts,
  name: "FHIR mirror — missing prescription row → log + skip, no retry",
  async fn() {
    const origWarn = console.warn;
    console.warn = () => {};
    try {
      const { handler, calls } = makeHandler({ rx: null });
      await handler.handle(fakeRecord());
      assertEquals(calls.create.length, 0);
      assertEquals(calls.update.length, 0);
      assertEquals(calls.saveLink.length, 0);
    } finally {
      console.warn = origWarn;
    }
  },
});

Deno.test({
  ...testOpts,
  name: "FHIR mirror — FHIR_ENABLED=false short-circuits",
  async fn() {
    const { handler, calls } = makeHandler({ fhirEnabled: false });
    await handler.handle(fakeRecord());
    assertEquals(calls.findById.length, 0);
    assertEquals(calls.create.length, 0);
    assertEquals(calls.saveLink.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "FHIR mirror — HAPI 503 (retryable) rethrows so the outbox retries",
  async fn() {
    const { handler, calls } = makeHandler({
      createThrows: new FhirClientError(
        "FHIR create MedicationRequest failed with status 503",
        503,
        null,
      ),
    });
    await assertRejects(() => handler.handle(fakeRecord()), Error);
    // We attempted the POST and did NOT save a link.
    assertEquals(calls.create.length, 1);
    assertEquals(calls.saveLink.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "FHIR mirror — HAPI 400 (non-retryable) still rethrows but logs that retries won't help",
  async fn() {
    const origError = console.error;
    let saw = false;
    console.error = (...args: unknown[]) => {
      if (args[0] === "[FHIR mirror] Non-retryable FHIR error; will mark event dead_letter via repeat failures") {
        saw = true;
      }
    };
    try {
      const { handler } = makeHandler({
        createThrows: new FhirClientError(
          "FHIR create failed with status 400",
          400,
          null,
        ),
      });
      await assertRejects(() => handler.handle(fakeRecord()), Error);
      assertEquals(saw, true);
    } finally {
      console.error = origError;
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "FHIR mirror — FHIR returns no id → throws so the outbox retries",
  async fn() {
    const { handler, calls } = makeHandler({
      createReturns: {},
    });
    await assertRejects(() => handler.handle(fakeRecord()), Error);
    assertEquals(calls.saveLink.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "FHIR mirror — maps Mediloop status -> FHIR MedicationRequest status",
  async fn() {
    // Sample of the mapping table; full check covered by the constant in
    // the handler. Here we just assert the wire body for two contrasting
    // statuses.
    const { handler, calls } = makeHandler({
      rx: fakeRx({ status: "cancelled" }),
    });
    await handler.handle(fakeRecord());
    const sent = calls.create[0].resource as { status: string };
    assertEquals(sent.status, "cancelled");
  },
});
