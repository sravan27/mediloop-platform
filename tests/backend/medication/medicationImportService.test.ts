import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { bdpmMedicationAdapter } from "../../../backend/modules/medication/adapters/bdpmMedicationAdapter.ts";
import {
  MedicationImportService,
  type MedicationImportTransactionFn,
} from "../../../backend/modules/medication/services/medicationImportService.ts";
import { formatMedicationImportCliReport } from "../../../backend/modules/medication/services/medicationImportReporting.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";
import type { MedicationImportRepository } from "../../../backend/modules/medication/repositories/medicationImportRepository.ts";
import type {
  MedicationSourceRecordApplyStatus,
  MedicationSourceSystem,
  NormalizedMedicationRecord,
} from "../../../backend/modules/medication/types/normalizedMedication.ts";
import { BDPM_FLAT_FIXTURE_DIR } from "../../../backend/modules/medication/adapters/bdpmMedicationAdapter.ts";
import { hashMedicationRecord } from "../../../backend/modules/medication/services/medicationRecordHash.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const inlineTransaction: MedicationImportTransactionFn = async (fn) => {
  const runner = {
    query: async () => ({ rows: [] as Record<string, unknown>[] }),
  } as QueryRunner;
  return await fn(runner);
};

type MockCatalogRow = {
  id: string;
  contentHashHint: string | null;
  sourceIdentifier: string | null;
  metadata: Record<string, unknown>;
};

type MockState = {
  batchesCreated: number;
  sourceRecords: Array<{ applyStatus: string; contentHash: string }>;
  catalog: Map<string, MockCatalogRow>;
  latestHashBySourceId: Map<string, string>;
  outboxEvents: Array<{ eventType: string; aggregateId: string }>;
};

function createMockOutbox(state: MockState) {
  return {
    appendEvent: async (input: {
      eventType: string;
      aggregateId: string;
    }) => {
      state.outboxEvents.push({
        eventType: input.eventType,
        aggregateId: input.aggregateId,
      });
      return {} as never;
    },
  };
}

function catalogKey(code: string, codeSystem: string): string {
  return `${codeSystem}:${code}`;
}

function createMockRepo(state: MockState): MedicationImportRepository {
  return {
    createBatch: async () => {
      state.batchesCreated++;
      return {
        id: "batch-test-1",
        sourceSystem: "BDPM",
        sourceVersion: "bdpm-test",
        dryRun: false,
        status: "running",
        stats: {
          parsed: 0,
          inserted: 0,
          updated: 0,
          skipped: 0,
          conflicts: 0,
          errors: 0,
        },
      };
    },
    completeBatch: async () => {},
    findLatestSourceHash: async (
      _sys: MedicationSourceSystem,
      sourceIdentifier: string,
    ) => state.latestHashBySourceId.get(sourceIdentifier) ?? null,
    insertSourceRecord: async (input: {
      sourceIdentifier: string;
      contentHash: string;
      applyStatus: MedicationSourceRecordApplyStatus;
    }) => {
      state.sourceRecords.push({
        applyStatus: input.applyStatus,
        contentHash: input.contentHash,
      });
      if (input.applyStatus === "applied" || input.applyStatus === "skipped") {
        state.latestHashBySourceId.set(
          input.sourceIdentifier,
          input.contentHash,
        );
      }
    },
    upsertCatalogFromNormalized: async (
      record: NormalizedMedicationRecord,
      _batchId: string,
    ) => {
      const key = catalogKey(record.code, record.codeSystem);
      const hash = String(record.metadata?.lastContentHash ?? "");
      const existing = state.catalog.get(key);
      if (!existing) {
        const id = `cat-${state.catalog.size + 1}`;
        state.catalog.set(key, {
          id,
          contentHashHint: hash,
          sourceIdentifier: record.sourceIdentifier,
          metadata: { ...(record.metadata ?? {}) },
        });
        return { id, action: "inserted" as const };
      }
      state.catalog.set(key, {
        id: existing.id,
        contentHashHint: hash,
        sourceIdentifier: record.sourceIdentifier,
        metadata: { ...(record.metadata ?? {}) },
      });
      return { id: existing.id, action: "updated" as const };
    },
    findCatalogByCode: async (code: string, codeSystem: string) => {
      const row = state.catalog.get(catalogKey(code, codeSystem));
      if (!row) return null;
      return {
        ...row,
        isActive: true,
      };
    },
  } as unknown as MedicationImportRepository;
}

async function firstFlatRecord(): Promise<NormalizedMedicationRecord> {
  const parsed = await bdpmMedicationAdapter.parseFromDirectory({
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-test",
  });
  return parsed.records[0];
}

Deno.test({
  name: "MedicationImportService dry-run performs no writes",
  ...testOpts,
}, async () => {
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map(),
    latestHashBySourceId: new Map(),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );
  const report = await service.runImport(bdpmMedicationAdapter, {
    dryRun: true,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-test",
  });

  assertEquals(report.batchId, "dry-run-no-database");
  assertEquals(state.batchesCreated, 0);
  assertEquals(state.sourceRecords.length, 0);
  assertEquals(report.stats.parsed, 2);
  assertEquals(report.stats.inserted, 2);

  const cli = formatMedicationImportCliReport(report);
  assertEquals(cli.runMode, "dry_run");
  assertEquals(cli.batchId, "dry-run-no-database");
  assertEquals(state.outboxEvents.length, 0);
});

Deno.test({
  name: "MedicationImportService apply report includes batchId for CLI",
  ...testOpts,
}, async () => {
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map(),
    latestHashBySourceId: new Map(),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );
  const report = await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-test",
  });
  const cli = formatMedicationImportCliReport(report) as {
    batchId: string;
    runMode: string;
  };
  assertEquals(cli.runMode, "apply");
  assertEquals(cli.batchId, "batch-test-1");
  assertEquals(state.outboxEvents.length, 2);
});

Deno.test({
  name: "MedicationImportService apply emits medication.catalog.created",
  ...testOpts,
}, async () => {
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map(),
    latestHashBySourceId: new Map(),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );
  await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-test",
  });
  assertEquals(
    state.outboxEvents.filter((e) => e.eventType === "medication.catalog.created")
      .length,
    2,
  );
});

Deno.test({
  name: "MedicationImportService apply writes batch and source records",
  ...testOpts,
}, async () => {
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map(),
    latestHashBySourceId: new Map(),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );
  const report = await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-test",
  });

  assertEquals(state.batchesCreated, 1);
  assertEquals(report.stats.inserted, 2);
  assertEquals(state.sourceRecords.length, 2);
  assertEquals(
    state.sourceRecords.every((r) => r.applyStatus === "applied"),
    true,
  );
  assertEquals(state.catalog.size, 2);
});

Deno.test({
  name: "MedicationImportService re-apply skips when catalog lastContentHash matches",
  ...testOpts,
}, async () => {
  const parsed = await bdpmMedicationAdapter.parseFromDirectory({
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-catalog-skip",
  });
  const staleSourceHash =
    "deadbeef000000000000000000000000000000000000000000000000";
  const catalog = new Map<string, MockCatalogRow>();
  const latestHashBySourceId = new Map<string, string>();
  let idx = 0;
  for (const record of parsed.records) {
    const hash = await hashMedicationRecord(record);
    catalog.set(catalogKey(record.code, record.codeSystem), {
      id: `existing-${++idx}`,
      contentHashHint: hash,
      sourceIdentifier: record.sourceIdentifier,
      metadata: { lastContentHash: hash },
    });
    latestHashBySourceId.set(record.sourceIdentifier, staleSourceHash);
  }
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog,
    latestHashBySourceId,
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );
  const report = await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-catalog-skip",
  });
  assertEquals(report.stats.skipped, parsed.records.length);
  assertEquals(report.stats.updated, 0);
  assertEquals(state.outboxEvents.length, 0);
});

Deno.test({
  name: "MedicationImportService re-apply skips unchanged rows",
  ...testOpts,
}, async () => {
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map(),
    latestHashBySourceId: new Map(),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );

  await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-test",
  });

  const report2 = await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-test",
  });

  assertEquals(report2.stats.skipped, 2);
  assertEquals(report2.stats.inserted, 0);
  assertEquals(report2.stats.updated, 0);
  assertEquals(state.outboxEvents.length, 2);
});

Deno.test({
  name: "MedicationImportService stale catalog hash updates without manual cleanup",
  ...testOpts,
}, async () => {
  const record = await firstFlatRecord();
  const newHash = await hashMedicationRecord(record);
  const staleHash = "deadbeef000000000000000000000000000000000000000000000000";
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map([
      [
        catalogKey(record.code, record.codeSystem),
        {
          id: "existing-1",
          contentHashHint: staleHash,
          sourceIdentifier: record.sourceIdentifier,
          metadata: { lastContentHash: staleHash },
        },
      ],
    ]),
    latestHashBySourceId: new Map([[record.sourceIdentifier, staleHash]]),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );
  const report = await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-encoding-v2",
  });

  assertEquals(report.stats.conflicts, 0);
  assertEquals(report.stats.updated >= 1, true);
  assertEquals(state.catalog.get(catalogKey(record.code, record.codeSystem))
    ?.contentHashHint, newHash);
});

Deno.test({
  name: "MedicationImportService manualOverride blocks update",
  ...testOpts,
}, async () => {
  const record = await firstFlatRecord();
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map([
      [
        catalogKey(record.code, record.codeSystem),
        {
          id: "existing-1",
          contentHashHint: "old",
          sourceIdentifier: record.sourceIdentifier,
          metadata: { manualOverride: true },
        },
      ],
    ]),
    latestHashBySourceId: new Map(),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );
  const report = await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-blocked",
  });
  assertEquals(report.stats.conflicts >= 1, true);
  const protectedRow = state.catalog.get(
    catalogKey(record.code, record.codeSystem),
  );
  assertEquals(protectedRow?.metadata.manualOverride, true);
  assertEquals(
    state.outboxEvents.some((e) => e.aggregateId === "existing-1"),
    false,
  );
});

Deno.test({
  name: "MedicationImportService dry-run reports would-update without writes",
  ...testOpts,
}, async () => {
  const record = await firstFlatRecord();
  const oldHash = "stale-hash";
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map([
      [
        catalogKey(record.code, record.codeSystem),
        {
          id: "existing-1",
          contentHashHint: oldHash,
          sourceIdentifier: record.sourceIdentifier,
          metadata: { lastContentHash: oldHash },
        },
      ],
    ]),
    latestHashBySourceId: new Map([[record.sourceIdentifier, oldHash]]),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );
  const report = await service.runImport(bdpmMedicationAdapter, {
    dryRun: true,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-dry",
  });
  assertEquals(report.stats.updated >= 1, true);
  assertEquals(report.stats.conflicts, 0);
  assertEquals(state.sourceRecords.length, 0);
});

Deno.test({
  name: "MedicationImportService changed source hash updates catalog",
  ...testOpts,
}, async () => {
  const record = await firstFlatRecord();
  const oldHash = await hashMedicationRecord({
    ...record,
    atcCode: "OLD00000",
  });
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map([
      [
        catalogKey(record.code, record.codeSystem),
        {
          id: "existing-1",
          contentHashHint: null,
          sourceIdentifier: record.sourceIdentifier,
          metadata: {},
        },
      ],
    ]),
    latestHashBySourceId: new Map([[record.sourceIdentifier, oldHash]]),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );
  const report = await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-test-v2",
  });

  assertEquals(report.stats.updated >= 1, true);
  const applied = state.sourceRecords.filter((r) => r.applyStatus === "applied");
  assertEquals(applied.length >= 1, true);
  assertEquals(
    state.outboxEvents.some((e) => e.eventType === "medication.catalog.updated"),
    true,
  );
});

Deno.test({
  name: "MedicationImportService apply with disableOutbox writes no events",
  ...testOpts,
}, async () => {
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map(),
    latestHashBySourceId: new Map(),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    inlineTransaction,
    createMockOutbox(state) as never,
  );
  await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-no-outbox",
    disableOutbox: true,
  });
  assertEquals(state.outboxEvents.length, 0);
});

Deno.test({
  name: "MedicationImportService apply uses multiple transactions when chunk-size=1",
  ...testOpts,
}, async () => {
  let txCount = 0;
  const countingTx: MedicationImportTransactionFn = async (fn) => {
    txCount++;
    return await inlineTransaction(fn);
  };
  const state: MockState = {
    batchesCreated: 0,
    sourceRecords: [],
    catalog: new Map(),
    latestHashBySourceId: new Map(),
    outboxEvents: [],
  };
  const service = new MedicationImportService(
    createMockRepo(state),
    countingTx,
    createMockOutbox(state) as never,
  );
  const report = await service.runImport(bdpmMedicationAdapter, {
    dryRun: false,
    fileDir: BDPM_FLAT_FIXTURE_DIR,
    sourceVersion: "bdpm-chunked",
    chunkSize: 1,
    disableOutbox: true,
  });
  assertEquals(report.stats.parsed, 2);
  assertEquals(txCount, 2);
});
