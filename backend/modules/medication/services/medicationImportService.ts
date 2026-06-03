/**
 * Medication databank import — dry-run (no DB writes), chunked idempotent apply.
 */

import type { MedicationDataSourceAdapter } from "../adapters/medicationDataSourceAdapter.ts";
import {
  MedicationImportRepository,
  medicationImportRepository,
} from "../repositories/medicationImportRepository.ts";
import type {
  MedicationImportBatchStats,
  MedicationImportReport,
  NormalizedMedicationRecord,
} from "../types/normalizedMedication.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { buildPersistedBatchStats } from "./medicationImportReporting.ts";
import {
  OutboxRepository,
  outboxRepository,
} from "../../shared/events/outboxRepository.ts";
import type { DomainEventType } from "../../prescriptions/types/statuses.ts";
import {
  type MedicationImportRunOptions,
  isOutboxDisabledForImport,
  prepareImportRecords,
  resolveChunkSize,
  resolveProgressEvery,
} from "./medicationImportApplyOptions.ts";

export type MedicationImportTransactionFn = <T>(
  fn: (runner: QueryRunner) => Promise<T>,
) => Promise<T>;

const DRY_RUN_BATCH_ID = "dry-run-no-database";

type ApplyCounters = MedicationImportBatchStats;

export class MedicationImportService {
  constructor(
    private readonly repo: MedicationImportRepository = medicationImportRepository,
    private readonly runInTransaction: MedicationImportTransactionFn = withTransaction,
    private readonly outbox: OutboxRepository = outboxRepository,
  ) {}

  private async parseAdapter(
    adapter: MedicationDataSourceAdapter,
    options: MedicationImportRunOptions,
  ) {
    const input = {
      fixturePath: options.fixturePath,
      fileDir: options.fileDir,
      sourceVersion: options.sourceVersion,
      limit: options.limit,
    };
    if (options.fileDir && adapter.parseFromDirectory) {
      return await adapter.parseFromDirectory({
        fileDir: options.fileDir,
        sourceVersion: options.sourceVersion,
        limit: options.limit,
      });
    }
    return await adapter.parseFromFixtures(input);
  }

  /**
   * Parse fixtures and hash records only — no database connection required.
   */
  async runParseOnly(
    adapter: MedicationDataSourceAdapter,
    options: MedicationImportRunOptions = {},
  ): Promise<MedicationImportReport> {
    const parsed = await this.parseAdapter(adapter, options);
    const { records, excludedInactive, excludedByLimit, excludedByCisFilter } =
      prepareImportRecords(
      parsed.records,
      options,
    );
    const warnings = [...(parsed.warnings ?? [])];
    if (excludedByCisFilter > 0) {
      warnings.push(
        `cisCodes: kept ${records.length} row(s); excluded ${excludedByCisFilter} not matching filter.`,
      );
    }
    if (excludedInactive > 0) {
      warnings.push(
        `onlyActive: excluded ${excludedInactive} inactive row(s) after parse.`,
      );
    }
    if (excludedByLimit > 0) {
      warnings.push(
        `limit: excluded ${excludedByLimit} row(s) beyond cap.`,
      );
    }
    const stats: MedicationImportBatchStats = {
      parsed: records.length,
      inserted: records.length,
      updated: 0,
      skipped: 0,
      conflicts: 0,
      errors: parsed.lineErrors?.length ?? 0,
    };
    return {
      batchId: "parse-only-no-database",
      sourceSystem: adapter.sourceSystem,
      sourceVersion: parsed.sourceVersion,
      dryRun: true,
      stats,
      conflictSourceIdentifiers: [],
      errorMessages: parsed.lineErrors ?? [],
      filesProcessed: parsed.filesProcessed,
      warnings,
    };
  }

  async runImport(
    adapter: MedicationDataSourceAdapter,
    options: MedicationImportRunOptions = {},
  ): Promise<MedicationImportReport> {
    if (!adapter.isEnabled()) {
      throw new Error(`Adapter ${adapter.sourceSystem} is not enabled.`);
    }

    const parsed = await this.parseAdapter(adapter, options);
    const dryRun = options.dryRun ?? false;
    const { records, excludedInactive, excludedByLimit, excludedByCisFilter } =
      prepareImportRecords(
      parsed.records,
      options,
    );
    const warnings = [...(parsed.warnings ?? [])];
    if (excludedByCisFilter > 0) {
      warnings.push(
        `cisCodes: kept ${records.length} row(s); excluded ${excludedByCisFilter} not matching filter.`,
      );
    }
    if (excludedInactive > 0) {
      warnings.push(
        `onlyActive: excluded ${excludedInactive} inactive row(s) before apply.`,
      );
    }
    if (excludedByLimit > 0) {
      warnings.push(
        `limit: excluded ${excludedByLimit} row(s) beyond cap.`,
      );
    }
    if (isOutboxDisabledForImport(options)) {
      warnings.push(
        "Outbox disabled for this run (no medication.catalog.* events).",
      );
    }

    const stats: MedicationImportBatchStats = {
      parsed: records.length,
      inserted: 0,
      updated: 0,
      skipped: 0,
      conflicts: 0,
      errors: parsed.lineErrors?.length ?? 0,
    };
    const conflictSourceIdentifiers: string[] = [];
    const errorMessages: string[] = [...(parsed.lineErrors ?? [])];

    if (dryRun) {
      await this.simulateDryRun(
        adapter,
        records,
        stats,
        conflictSourceIdentifiers,
      );
      return {
        batchId: DRY_RUN_BATCH_ID,
        sourceSystem: adapter.sourceSystem,
        sourceVersion: parsed.sourceVersion,
        dryRun: true,
        stats,
        conflictSourceIdentifiers,
        errorMessages,
        filesProcessed: parsed.filesProcessed,
        warnings,
      };
    }

    let recordsToApply = records;
    let batchId = options.batchId?.trim() || options.resumeBatchId?.trim();

    if (options.resumeBatchId?.trim()) {
      batchId = options.resumeBatchId.trim();
      await this.repo.prepareBatchResume(batchId);
      const skip = await this.repo.listSourceIdentifiersForBatch(batchId);
      const skipSet = new Set(skip);
      const before = recordsToApply.length;
      recordsToApply = recordsToApply.filter(
        (r) => !skipSet.has(r.sourceIdentifier),
      );
      warnings.push(
        `resumeBatch: skipping ${before - recordsToApply.length} row(s) already recorded on batch ${batchId}.`,
      );
      stats.parsed = recordsToApply.length;
    }

    if (recordsToApply.length === 0) {
      const emptyBatchId = batchId ?? "no-rows-to-apply";
      return {
        batchId: emptyBatchId,
        sourceSystem: adapter.sourceSystem,
        sourceVersion: parsed.sourceVersion,
        dryRun: false,
        stats: buildPersistedBatchStats(
          stats,
          conflictSourceIdentifiers,
          parsed.filesProcessed,
          warnings,
        ),
        conflictSourceIdentifiers,
        errorMessages,
        filesProcessed: parsed.filesProcessed,
        warnings,
      };
    }

    if (!batchId) {
      const batch = await this.repo.createBatch({
        sourceSystem: adapter.sourceSystem,
        sourceVersion: parsed.sourceVersion,
        dryRun: false,
        createdBy: options.createdBy,
      });
      batchId = batch.id;
    } else if (!options.resumeBatchId?.trim()) {
      await this.repo.touchBatchRunning(batchId);
    }

    const chunkSize = resolveChunkSize(options);
    const progressEvery = resolveProgressEvery(options);
    const disableOutbox = isOutboxDisabledForImport(options);
    let processedInRun = 0;
    const total = recordsToApply.length;

    console.log(
      `[medication-import] Applying ${total} row(s) in chunks of ${chunkSize} (batch ${batchId})...`,
    );

    for (let offset = 0; offset < recordsToApply.length; offset += chunkSize) {
      const chunk = recordsToApply.slice(offset, offset + chunkSize);
      await this.runInTransaction(async (runner) => {
        for (const record of chunk) {
          await this.applyOneRecord(
            adapter,
            record,
            batchId!,
            stats,
            conflictSourceIdentifiers,
            errorMessages,
            disableOutbox,
            runner,
          );
          processedInRun++;
          if (
            processedInRun % progressEvery === 0 ||
            processedInRun === total
          ) {
            console.log(
              `[medication-import] progress ${processedInRun}/${total} (inserted=${stats.inserted}, updated=${stats.updated}, skipped=${stats.skipped}, conflicts=${stats.conflicts}, errors=${stats.errors})`,
            );
            if (options.batchId) {
              await this.repo.updateBatchProgress(
                batchId!,
                buildPersistedBatchStats(
                  { ...stats, parsed: total },
                  conflictSourceIdentifiers,
                  parsed.filesProcessed,
                  warnings,
                ),
              );
            }
          }
        }
      });
    }

    const persistedStats = buildPersistedBatchStats(
      stats,
      conflictSourceIdentifiers,
      parsed.filesProcessed,
      warnings,
    );

    await this.repo.completeBatch(batchId, {
      status: stats.errors > 0 ? "failed" : "completed",
      stats: persistedStats,
      errorSummary: errorMessages.length
        ? errorMessages.slice(0, 5).join("; ")
        : null,
    });

    return {
      batchId,
      sourceSystem: adapter.sourceSystem,
      sourceVersion: parsed.sourceVersion,
      dryRun: false,
      stats: persistedStats,
      conflictSourceIdentifiers,
      errorMessages,
      filesProcessed: parsed.filesProcessed,
      warnings,
    };
  }

  private async applyOneRecord(
    adapter: MedicationDataSourceAdapter,
    record: NormalizedMedicationRecord,
    batchId: string,
    stats: ApplyCounters,
    conflictSourceIdentifiers: string[],
    errorMessages: string[],
    disableOutbox: boolean,
    runner: QueryRunner,
  ): Promise<void> {
    try {
      const contentHash = await adapter.hashRecord(record);
      const previousHash = await this.repo.findLatestSourceHash(
        adapter.sourceSystem,
        record.sourceIdentifier,
        runner,
      );

      if (previousHash === contentHash) {
        stats.skipped++;
        await this.repo.insertSourceRecord(
          {
            importBatchId: batchId,
            sourceSystem: adapter.sourceSystem,
            sourceIdentifier: record.sourceIdentifier,
            contentHash,
            normalizedRecord: record,
            applyStatus: "skipped",
          },
          runner,
        );
        return;
      }

      const existing = await this.repo.findCatalogByCode(
        record.code,
        record.codeSystem,
        runner,
      );
      if (
        existing?.contentHashHint &&
        existing.contentHashHint !== contentHash
      ) {
        stats.conflicts++;
        conflictSourceIdentifiers.push(record.sourceIdentifier);
        await this.repo.insertSourceRecord(
          {
            importBatchId: batchId,
            sourceSystem: adapter.sourceSystem,
            sourceIdentifier: record.sourceIdentifier,
            contentHash,
            normalizedRecord: record,
            applyStatus: "conflict",
            medicationCatalogId: existing.id,
            errorMessage: "Catalog row exists with different content hash.",
          },
          runner,
        );
        return;
      }

      const result = await this.repo.upsertCatalogFromNormalized(
        {
          ...record,
          metadata: {
            ...(record.metadata ?? {}),
            lastContentHash: contentHash,
          },
        },
        batchId,
        runner,
      );

      if (result.action === "inserted") stats.inserted++;
      else stats.updated++;

      await this.repo.insertSourceRecord(
        {
          importBatchId: batchId,
          sourceSystem: adapter.sourceSystem,
          sourceIdentifier: record.sourceIdentifier,
          contentHash,
          normalizedRecord: record,
          applyStatus: "applied",
          medicationCatalogId: result.id,
        },
        runner,
      );

      if (!disableOutbox) {
        const eventType: DomainEventType = result.action === "inserted"
          ? "medication.catalog.created"
          : "medication.catalog.updated";

        await this.outbox.appendEvent(
          {
            eventType,
            aggregateType: "medication_catalog",
            aggregateId: result.id,
            tenantId: null,
            payload: {
              catalogId: result.id,
              code: record.code,
              codeSystem: record.codeSystem,
              sourceSystem: record.sourceSystem,
              sourceIdentifier: record.sourceIdentifier,
              importBatchId: batchId,
              contentHash,
              action: result.action,
            },
            correlationId: batchId,
          },
          runner,
        );
      }
    } catch (err) {
      stats.errors++;
      errorMessages.push(
        `${record.sourceIdentifier}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  /** Read-only simulation — no INSERT/UPDATE. */
  private async simulateDryRun(
    adapter: MedicationDataSourceAdapter,
    records: NormalizedMedicationRecord[],
    stats: MedicationImportBatchStats,
    conflictSourceIdentifiers: string[],
  ): Promise<void> {
    for (const record of records) {
      const contentHash = await adapter.hashRecord(record);
      const previousHash = await this.repo.findLatestSourceHash(
        adapter.sourceSystem,
        record.sourceIdentifier,
      );

      if (previousHash === contentHash) {
        stats.skipped++;
        continue;
      }

      const existing = await this.repo.findCatalogByCode(
        record.code,
        record.codeSystem,
      );
      if (
        existing?.contentHashHint &&
        existing.contentHashHint !== contentHash
      ) {
        stats.conflicts++;
        conflictSourceIdentifiers.push(record.sourceIdentifier);
        continue;
      }

      if (existing) {
        stats.updated++;
      } else {
        stats.inserted++;
      }
    }
  }
}

export const medicationImportService = new MedicationImportService();

// Re-export options type for callers
export type { MedicationImportRunOptions } from "./medicationImportApplyOptions.ts";
