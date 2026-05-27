/**
 * Unit tests for `createFhirMedicationMirrorHandler`.
 */

import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createFhirMedicationMirrorHandler } from "../../../backend/modules/medication/eventHandlers/fhirMedicationMirrorHandler.ts";
import { FhirClientError } from "../../../backend/modules/fhir/fhir.errors.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../../backend/modules/shared/events/outbox.types.ts";
import type { MedicationCatalogRow } from "../../../backend/modules/medication/repositories/medicationCatalogRepository.ts";
import type { FhirResource } from "../../../backend/modules/fhir/fhir.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const CATALOG_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
function fakeCatalog(
  overrides: Partial<MedicationCatalogRow> = {},
): MedicationCatalogRow {
  return {
    id: CATALOG_ID,
    code: "3400930000000",
    codeSystem: "CIP13",
    name: "Doliprane 500 mg",
    activeSubstance: "PARACETAMOL",
    dosageForm: "comprimé",
    strength: "500 mg",
    isActive: true,
    atcCode: "N02BE01",
    sourceSystem: "BDPM",
    sourceIdentifier: "cip-3400930000000",
    ...overrides,
  };
}

function fakeRecord(overrides: Partial<OutboxRecord> = {}): OutboxRecord {
  return {
    id: "evt-med-1",
    eventType: "medication.catalog.created",
    aggregateType: "medication_catalog",
    aggregateId: CATALOG_ID,
    tenantId: null,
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
  catalog?: MedicationCatalogRow | null;
  existingMedicationFhirId?: string | null;
  createReturns?: { id?: string };
  updateReturns?: { id?: string };
  createThrows?: Error;
  updateThrows?: Error;
  mirrorEnabled?: boolean;
}

function makeHandler(opts: ScenarioOptions = {}): {
  handler: OutboxEventHandler;
  calls: {
    create: number;
    update: number;
    saveLink: number;
  };
} {
  const calls = { create: 0, update: 0, saveLink: 0 };
  const catalog = opts.catalog === undefined ? fakeCatalog() : opts.catalog;

  const handler = createFhirMedicationMirrorHandler({
    isEnabled: () => opts.mirrorEnabled ?? true,
    catalogRepository: {
      findById: async () => catalog,
    } as never,
    getFhirId: async () => opts.existingMedicationFhirId ?? null,
    saveLink: async () => {
      calls.saveLink++;
    },
    fhirClient: {
      create: async () => {
        calls.create++;
        if (opts.createThrows) throw opts.createThrows;
        return (opts.createReturns ?? {
          resourceType: "Medication",
          id: "fhir-med-new",
        }) as FhirResource;
      },
      update: async () => {
        calls.update++;
        if (opts.updateThrows) throw opts.updateThrows;
        return (opts.updateReturns ?? {
          resourceType: "Medication",
          id: "fhir-med-existing",
        }) as FhirResource;
      },
    },
  });

  return { handler, calls };
}

Deno.test({
  name: "fhir medication mirror supports medication.catalog.* only",
  ...testOpts,
}, () => {
  const { handler } = makeHandler();
  assertEquals(handler.supports(fakeRecord()), true);
  assertEquals(
    handler.supports(fakeRecord({ eventType: "prescription.draft_created" })),
    false,
  );
});

Deno.test({
  name: "fhir medication mirror disabled short-circuits",
  ...testOpts,
}, async () => {
  const { handler, calls } = makeHandler({ mirrorEnabled: false });
  await handler.handle(fakeRecord());
  assertEquals(calls.create, 0);
  assertEquals(calls.update, 0);
});

Deno.test({
  name: "fhir medication mirror POST when no link",
  ...testOpts,
}, async () => {
  const { handler, calls } = makeHandler();
  await handler.handle(fakeRecord());
  assertEquals(calls.create, 1);
  assertEquals(calls.update, 0);
  assertEquals(calls.saveLink, 1);
});

Deno.test({
  name: "fhir medication mirror PUT when link exists",
  ...testOpts,
}, async () => {
  const { handler, calls } = makeHandler({
    existingMedicationFhirId: "fhir-med-99",
  });
  await handler.handle(
    fakeRecord({ eventType: "medication.catalog.updated" }),
  );
  assertEquals(calls.create, 0);
  assertEquals(calls.update, 1);
});

Deno.test({
  name: "fhir medication mirror deactivated forces inactive status",
  ...testOpts,
}, async () => {
  let capturedStatus: string | undefined;
  const handler = createFhirMedicationMirrorHandler({
    isEnabled: () => true,
    catalogRepository: {
      findById: async () => fakeCatalog({ isActive: true }),
    } as never,
    getFhirId: async () => "fhir-med-1",
    saveLink: async () => {},
    fhirClient: {
      create: async () =>
        ({ resourceType: "Medication", id: "x" }) as FhirResource,
      update: async (_t, _id, resource) => {
        capturedStatus = (resource as { status?: string }).status;
        return { resourceType: "Medication", id: "fhir-med-1" } as FhirResource;
      },
    },
  });

  await handler.handle(
    fakeRecord({ eventType: "medication.catalog.deactivated" }),
  );
  assertEquals(capturedStatus, "inactive");
});

Deno.test({
  name: "fhir medication mirror retryable 5xx throws",
  ...testOpts,
}, async () => {
  const { handler } = makeHandler({
    createThrows: new FhirClientError("server error", 503),
  });
  await assertRejects(
    () => handler.handle(fakeRecord()),
    FhirClientError,
  );
});

Deno.test({
  name: "fhir medication mirror retryable 429 throws",
  ...testOpts,
}, async () => {
  const { handler } = makeHandler({
    createThrows: new FhirClientError("rate limited", 429),
  });
  await assertRejects(
    () => handler.handle(fakeRecord()),
    FhirClientError,
  );
});

Deno.test({
  name: "fhir medication mirror non-retryable 4xx throws",
  ...testOpts,
}, async () => {
  const { handler } = makeHandler({
    createThrows: new FhirClientError("bad request", 400),
  });
  await assertRejects(
    () => handler.handle(fakeRecord()),
    FhirClientError,
  );
});
