/**
 * Unit tests for medication import batch rollback / deactivation.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  MedicationImportBatchDeactivationService,
} from "../../../backend/modules/medication/services/medicationImportBatchDeactivationService.ts";
import type { MedicationImportRepository } from "../../../backend/modules/medication/repositories/medicationImportRepository.ts";
import type { ImportBatchDetailRow } from "../../../backend/modules/medication/repositories/medicationImportRepository.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const BATCH_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAT_1 = "cccccccc-cccc-4ccc-8ccc-cccccccccc01";
const CAT_2 = "cccccccc-cccc-4ccc-8ccc-cccccccccc02";

const baseBatch: ImportBatchDetailRow = {
  id: BATCH_ID,
  sourceSystem: "BDPM",
  sourceVersion: "bdpm-test",
  dryRun: false,
  status: "completed",
  stats: {
    parsed: 2,
    inserted: 2,
    updated: 0,
    skipped: 0,
    conflicts: 0,
    errors: 0,
  },
  errorSummary: null,
  startedAt: "2026-05-19T10:00:00Z",
  completedAt: "2026-05-19T10:01:00Z",
  createdBy: null,
};

const catalogRows = [
  {
    id: CAT_1,
    code: "111",
    codeSystem: "CIP13",
    name: "Product A",
    isActive: true,
    marketingAuthorizationStatus: "authorized",
  },
  {
    id: CAT_2,
    code: "222",
    codeSystem: "CIP13",
    name: "Product B",
    isActive: true,
    marketingAuthorizationStatus: "authorized",
  },
];

type DeactivationMockState = {
  batch: ImportBatchDetailRow | null;
  catalogRows: typeof catalogRows;
  deactivatedIds: string[];
  outboxEvents: Array<{ eventType: string; aggregateId: string }>;
  finalizeCalled: boolean;
  fhirLinksDeleted: boolean;
  sourceRecordsDeleted: boolean;
};

function createMocks(state: DeactivationMockState) {
  const repo = {
    getBatchById: async () => state.batch,
    listCatalogRowsForBatchRollback: async () => state.catalogRows,
    countAppliedSourceRecordsForBatch: async () => 2,
    deactivateCatalogRowsByIds: async (input: { catalogIds: string[] }) => {
      state.deactivatedIds = [...input.catalogIds];
      return state.catalogRows
        .filter((r) => input.catalogIds.includes(r.id))
        .map((r) => ({ ...r, isActive: false, marketingAuthorizationStatus: "withdrawn" }));
    },
    finalizeBatchRollback: async () => {
      state.finalizeCalled = true;
    },
  } as unknown as MedicationImportRepository;

  const outbox = {
    appendEvent: async (input: { eventType: string; aggregateId: string }) => {
      state.outboxEvents.push({
        eventType: input.eventType,
        aggregateId: input.aggregateId,
      });
      return {} as never;
    },
  };

  const inlineTx = async <T>(fn: (runner: QueryRunner) => Promise<T>) => {
    const runner = {
      query: async () => ({ rows: [] as Record<string, unknown>[] }),
    } as QueryRunner;
    return await fn(runner);
  };

  return { repo, outbox, inlineTx };
}

Deno.test({
  name: "batch deactivation dry-run writes nothing",
  ...testOpts,
}, async () => {
  const state: DeactivationMockState = {
    batch: baseBatch,
    catalogRows,
    deactivatedIds: [],
    outboxEvents: [],
    finalizeCalled: false,
    fhirLinksDeleted: false,
    sourceRecordsDeleted: false,
  };
  const { repo, outbox, inlineTx } = createMocks(state);
  const service = new MedicationImportBatchDeactivationService(
    repo,
    outbox as never,
    inlineTx,
  );

  const report = await service.run({
    batchId: BATCH_ID,
    reason: "bad file",
    dryRun: true,
  });

  assertEquals(report.dryRun, true);
  assertEquals(report.apply, false);
  assertEquals(report.affectedCatalogCount, 2);
  assertEquals(state.deactivatedIds.length, 0);
  assertEquals(state.outboxEvents.length, 0);
  assertEquals(state.finalizeCalled, false);
});

Deno.test({
  name: "batch deactivation apply works for update-only batch stats",
  ...testOpts,
}, async () => {
  const state: DeactivationMockState = {
    batch: {
      ...baseBatch,
      stats: {
        parsed: 1046,
        inserted: 0,
        updated: 1046,
        skipped: 193,
        conflicts: 0,
        errors: 0,
      },
    },
    catalogRows,
    deactivatedIds: [],
    outboxEvents: [],
    finalizeCalled: false,
    fhirLinksDeleted: false,
    sourceRecordsDeleted: false,
  };
  const { repo, outbox, inlineTx } = createMocks(state);
  const service = new MedicationImportBatchDeactivationService(
    repo,
    outbox as never,
    inlineTx,
  );

  const report = await service.run({
    batchId: BATCH_ID,
    reason: "encoding re-import rollback test",
    apply: true,
    emitFhirEvents: false,
  });

  assertEquals(report.apply, true);
  assertEquals(report.affectedCatalogCount, 2);
  assertEquals(state.deactivatedIds.length, 2);
  assertEquals(state.finalizeCalled, true);
});

Deno.test({
  name: "batch deactivation apply marks rows inactive",
  ...testOpts,
}, async () => {
  const state: DeactivationMockState = {
    batch: baseBatch,
    catalogRows,
    deactivatedIds: [],
    outboxEvents: [],
    finalizeCalled: false,
    fhirLinksDeleted: false,
    sourceRecordsDeleted: false,
  };
  const { repo, outbox, inlineTx } = createMocks(state);
  const service = new MedicationImportBatchDeactivationService(
    repo,
    outbox as never,
    inlineTx,
  );

  const report = await service.run({
    batchId: BATCH_ID,
    reason: "bad file",
    apply: true,
    emitFhirEvents: false,
  });

  assertEquals(report.apply, true);
  assertEquals(report.affectedCatalogCount, 2);
  assertEquals(state.deactivatedIds.sort(), [CAT_1, CAT_2].sort());
  assertEquals(state.finalizeCalled, true);
  assertEquals(state.outboxEvents.length, 0);
});

Deno.test({
  name: "batch deactivation rejects missing reason",
  ...testOpts,
}, async () => {
  const state: DeactivationMockState = {
    batch: baseBatch,
    catalogRows,
    deactivatedIds: [],
    outboxEvents: [],
    finalizeCalled: false,
    fhirLinksDeleted: false,
    sourceRecordsDeleted: false,
  };
  const { repo, outbox, inlineTx } = createMocks(state);
  const service = new MedicationImportBatchDeactivationService(
    repo,
    outbox as never,
    inlineTx,
  );

  const report = await service.run({ batchId: BATCH_ID, reason: "  " });
  assertEquals(report.errors.length > 0, true);
  assertEquals(state.deactivatedIds.length, 0);
});

Deno.test({
  name: "batch deactivation rejects nonexistent batch",
  ...testOpts,
}, async () => {
  const state: DeactivationMockState = {
    batch: null,
    catalogRows: [],
    deactivatedIds: [],
    outboxEvents: [],
    finalizeCalled: false,
    fhirLinksDeleted: false,
    sourceRecordsDeleted: false,
  };
  const { repo, outbox, inlineTx } = createMocks(state);
  const service = new MedicationImportBatchDeactivationService(
    repo,
    outbox as never,
    inlineTx,
  );

  const report = await service.run({
    batchId: BATCH_ID,
    reason: "test",
  });
  assertEquals(report.errors.some((e) => e.includes("not found")), true);
});

Deno.test({
  name: "batch deactivation rejects dry-run import batch",
  ...testOpts,
}, async () => {
  const state: DeactivationMockState = {
    batch: { ...baseBatch, dryRun: true },
    catalogRows: [],
    deactivatedIds: [],
    outboxEvents: [],
    finalizeCalled: false,
    fhirLinksDeleted: false,
    sourceRecordsDeleted: false,
  };
  const { repo, outbox, inlineTx } = createMocks(state);
  const service = new MedicationImportBatchDeactivationService(
    repo,
    outbox as never,
    inlineTx,
  );

  const report = await service.run({
    batchId: BATCH_ID,
    reason: "test",
  });
  assertEquals(report.errors.some((e) => e.includes("dry-run")), true);
});

Deno.test({
  name: "batch deactivation emits deactivated only when mirror active and flag set",
  ...testOpts,
}, async () => {
  const prevFhir = Deno.env.get("FHIR_ENABLED");
  const prevMed = Deno.env.get("MEDICATION_FHIR_MIRROR_ENABLED");
  Deno.env.set("FHIR_ENABLED", "true");
  Deno.env.set("MEDICATION_FHIR_MIRROR_ENABLED", "true");

  try {
    const state: DeactivationMockState = {
      batch: baseBatch,
      catalogRows,
      deactivatedIds: [],
      outboxEvents: [],
      finalizeCalled: false,
      fhirLinksDeleted: false,
      sourceRecordsDeleted: false,
    };
    const { repo, outbox, inlineTx } = createMocks(state);
    const service = new MedicationImportBatchDeactivationService(
      repo,
      outbox as never,
      inlineTx,
    );

    const withoutFlag = await service.run({
      batchId: BATCH_ID,
      reason: "test",
      apply: true,
      emitFhirEvents: false,
    });
    assertEquals(withoutFlag.fhirEventsEmitted, 0);
    assertEquals(state.outboxEvents.length, 0);

    state.deactivatedIds = [];
    state.outboxEvents = [];
    state.finalizeCalled = false;

    const withFlag = await service.run({
      batchId: BATCH_ID,
      reason: "test",
      apply: true,
      emitFhirEvents: true,
    });
    assertEquals(withFlag.fhirEventsEmitted, 2);
    assertEquals(state.outboxEvents.length, 2);
    assertEquals(
      state.outboxEvents.every((e) =>
        e.eventType === "medication.catalog.deactivated"
      ),
      true,
    );
  } finally {
    if (prevFhir === undefined) Deno.env.delete("FHIR_ENABLED");
    else Deno.env.set("FHIR_ENABLED", prevFhir);
    if (prevMed === undefined) {
      Deno.env.delete("MEDICATION_FHIR_MIRROR_ENABLED");
    } else Deno.env.set("MEDICATION_FHIR_MIRROR_ENABLED", prevMed);
  }
});

Deno.test({
  name: "batch deactivation repository does not delete catalog or fhir links",
  ...testOpts,
}, async () => {
  const state: DeactivationMockState = {
    batch: baseBatch,
    catalogRows,
    deactivatedIds: [],
    outboxEvents: [],
    finalizeCalled: false,
    fhirLinksDeleted: false,
    sourceRecordsDeleted: false,
  };

  const repo = {
    getBatchById: async () => state.batch,
    listCatalogRowsForBatchRollback: async () => state.catalogRows,
    countAppliedSourceRecordsForBatch: async () => 2,
    deactivateCatalogRowsByIds: async (input: { catalogIds: string[] }) => {
      if ((input as { deleteFhir?: boolean }).deleteFhir) {
        state.fhirLinksDeleted = true;
      }
      state.deactivatedIds = input.catalogIds;
      return catalogRows.map((r) => ({ ...r, isActive: false }));
    },
    finalizeBatchRollback: async () => {
      state.finalizeCalled = true;
    },
    deleteCatalogRows: async () => {
      throw new Error("must not delete catalog rows");
    },
    deleteFhirResourceLinks: async () => {
      state.fhirLinksDeleted = true;
    },
    deleteSourceRecordsForBatch: async () => {
      state.sourceRecordsDeleted = true;
    },
  } as unknown as MedicationImportRepository;

  const { outbox, inlineTx } = createMocks(state);
  const service = new MedicationImportBatchDeactivationService(
    repo,
    outbox as never,
    inlineTx,
  );

  await service.run({
    batchId: BATCH_ID,
    reason: "rollback test",
    apply: true,
  });

  assertEquals(state.fhirLinksDeleted, false);
  assertEquals(state.sourceRecordsDeleted, false);
  assertEquals(state.deactivatedIds.length, 2);
});
