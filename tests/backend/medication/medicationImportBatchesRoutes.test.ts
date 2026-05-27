/**
 * Handler-level tests for medication import reporting routes (superadmin only).
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { Context } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  getImportBatchHandler,
  listImportBatchSourceRecordsHandler,
  listImportBatchesHandler,
} from "../../../backend/modules/medication/routes/medicationImportBatches.ts";
import { MedicationImportReadService } from "../../../backend/modules/medication/services/medicationImportReadService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const BATCH_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

interface CapturedResponse {
  status: number;
  body: unknown;
}
function fabricate(opts: {
  user?: { id: string; role: string } | null;
  params?: Record<string, string>;
  search?: string;
} = {}) {
  const captured: CapturedResponse = { status: 0, body: null };
  const url = new URL(
    `http://test.local/api/medication/import-batches${opts.search ?? ""}`,
  );

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: "admin-1",
        role: "superadmin",
      },
    },
    params: opts.params ?? {},
    request: { url: url.toString() },
    response: {
      get status() {
        return captured.status;
      },
      set status(v: number) {
        captured.status = v;
      },
      get body() {
        return captured.body;
      },
      set body(v: unknown) {
        captured.body = v;
      },
    },
  };
  return { ctx: ctx as unknown as Context, captured };
}

const fakeBatch = {
  id: BATCH_ID,
  sourceSystem: "BDPM" as const,
  sourceVersion: "bdpm-2026-05-19",
  dryRun: false,
  runMode: "apply" as const,
  status: "completed",
  stats: {
    parsed: 2,
    inserted: 2,
    updated: 0,
    skipped: 0,
    conflicts: 1,
    errors: 0,
    filesProcessed: ["CIS_CIP_bdpm.txt"],
    warnings: ["Optional file missing"],
    conflictSourceIdentifiers: ["cip-3400930000000"],
  },
  filesProcessed: ["CIS_CIP_bdpm.txt"],
  warnings: ["Optional file missing"],
  conflictCount: 1,
  conflictSourceIdentifiers: ["cip-3400930000000"],
  errorSummary: null,
  startedAt: "2026-05-19T10:00:00.000Z",
  completedAt: "2026-05-19T10:01:00.000Z",
  createdBy: null,
  rollbackDeactivated: false,
  rollback: undefined,
};

const fakeService = {
  listBatches: async () => ({ batches: [fakeBatch], total: 1 }),
  getBatchDetail: async (id: string) =>
    id === BATCH_ID
      ? {
        ...fakeBatch,
        conflicts: [{
          sourceIdentifier: "cip-3400930000000",
          contentHash: "abc123",
          errorMessage: "Catalog row exists with different content hash.",
          medicationCatalogId: "cat-1",
          summary: {
            code: "3400930000000",
            codeSystem: "CIP13",
            name: "Test product",
          },
        }],
      }
      : null,
  listSourceRecords: async (id: string) =>
    id === BATCH_ID
      ? {
        total: 1,
        records: [{
          id: "rec-1",
          sourceSystem: "BDPM" as const,
          sourceIdentifier: "cip-3400930000000",
          contentHash: "abc123",
          applyStatus: "conflict" as const,
          errorMessage: "conflict",
          medicationCatalogId: "cat-1",
          createdAt: "2026-05-19T10:00:30.000Z",
          summary: {
            code: "3400930000000",
            codeSystem: "CIP13",
            name: "Test product",
          },
        }],
      }
      : null,
} as unknown as MedicationImportReadService;

Deno.test({
  name: "import-batches list — superadmin 200",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate();
  await listImportBatchesHandler(fakeService)(ctx);
  assertEquals(captured.status, 200);
  const body = captured.body as { batches: unknown[] };
  assertEquals(body.batches.length, 1);
});

Deno.test({
  name: "import-batches list — doctor 403",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate({ user: { id: "d1", role: "doctor" } });
  await listImportBatchesHandler(fakeService)(ctx);
  assertEquals(captured.status, 403);
});

Deno.test({
  name: "import-batches list — pharmacist 403",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate({ user: { id: "ph1", role: "pharmacist" } });
  await listImportBatchesHandler(fakeService)(ctx);
  assertEquals(captured.status, 403);
});

Deno.test({
  name: "import-batches detail — conflicts visible",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate({ params: { batchId: BATCH_ID } });
  await getImportBatchHandler(fakeService)(ctx);
  assertEquals(captured.status, 200);
  const body = captured.body as { batch: { conflicts: unknown[]; warnings: string[] } };
  assertEquals(body.batch.conflicts.length, 1);
  assertEquals(body.batch.warnings.length, 1);
});

Deno.test({
  name: "import-batches source-records — no raw payload fields",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate({ params: { batchId: BATCH_ID } });
  await listImportBatchSourceRecordsHandler(fakeService)(ctx);
  assertEquals(captured.status, 200);
  const body = captured.body as { records: Record<string, unknown>[] };
  const record = body.records[0];
  assertEquals("normalizedRecord" in record, false);
  assertEquals("metadata" in (record.summary as Record<string, unknown>), false);
  assertEquals(record.summary, {
    code: "3400930000000",
    codeSystem: "CIP13",
    name: "Test product",
  });
});

Deno.test({
  name: "import-batches source-records — includePayload rejected",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate({
    params: { batchId: BATCH_ID },
    search: "?includePayload=true",
  });
  await listImportBatchSourceRecordsHandler(fakeService)(ctx);
  assertEquals(captured.status, 400);
});
