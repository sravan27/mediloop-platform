/**
 * Medication databank import — dry-run (no DB writes), idempotent apply.
 */

import type { MedicationDataSourceAdapter } from "../adapters/medicationDataSourceAdapter.ts";
import {
  MedicationImportRepository,
  medicationImportRepository,
} from "../repositories/medicationImportRepository.ts";
import type {
  MedicationImportBatchStats,
  MedicationImportReport,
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

export type MedicationImportTransactionFn = <T>(
  fn: (runner: QueryRunner) => Promise<T>,
) => Promise<T>;

const DRY_RUN_BATCH_ID = "dry-run-no-database";

export interface MedicationImportRunOptions {
  dryRun?: boolean;
  fixturePath?: string;
  fileDir?: string;
  sourceVersion?: string;
  createdBy?: string | null;
}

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
    };
    if (options.fileDir && adapter.parseFromDirectory) {
      return await adapter.parseFromDirectory({
        fileDir: options.fileDir,
        sourceVersion: options.sourceVersion,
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
    const stats: MedicationImportBatchStats = {
      parsed: parsed.records.length,
      inserted: parsed.records.length,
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
      warnings: parsed.warnings,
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

    const stats: MedicationImportBatchStats = {
      parsed: parsed.records.length,
      inserted: 0,
      updated: 0,
      skipped: 0,
      conflicts: 0,
      errors: parsed.lineErrors?.length ?? 0,
    };
    const conflictSourceIdentifiers: string[] = [];
    const errorMessages: string[] = [...(parsed.lineErrors ?? [])];

    if (dryRun) {
      await this.simulateDryRun(adapter, parsed.records, stats, conflictSourceIdentifiers);
      return {
        batchId: DRY_RUN_BATCH_ID,
        sourceSystem: adapter.sourceSystem,
        sourceVersion: parsed.sourceVersion,
        dryRun: true,
        stats,
        conflictSourceIdentifiers,
        errorMessages,
        filesProcessed: parsed.filesProcessed,
        warnings: parsed.warnings,
      };
    }

    return await this.runInTransaction(async (runner) => {
      const batch = await this.repo.createBatch(
        {
          sourceSystem: adapter.sourceSystem,
          sourceVersion: parsed.sourceVersion,
          dryRun: false,
          createdBy: options.createdBy,
        },
        runner,
      );

      for (const record of parsed.records) {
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
                importBatchId: batch.id,
                sourceSystem: adapter.sourceSystem,
                sourceIdentifier: record.sourceIdentifier,
                contentHash,
                normalizedRecord: record,
                applyStatus: "skipped",
              },
              runner,
            );
            continue;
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
                importBatchId: batch.id,
                sourceSystem: adapter.sourceSystem,
                sourceIdentifier: record.sourceIdentifier,
                contentHash,
                normalizedRecord: record,
                applyStatus: "conflict",
                medicationCatalogId: existing.id,
                errorMessage:
                  "Catalog row exists with different content hash.",
              },
              runner,
            );
            continue;
          }

          const result = await this.repo.upsertCatalogFromNormalized(
            {
              ...record,
              metadata: {
                ...(record.metadata ?? {}),
                lastContentHash: contentHash,
              },
            },
            batch.id,
            runner,
          );

          if (result.action === "inserted") stats.inserted++;
          else stats.updated++;

          await this.repo.insertSourceRecord(
            {
              importBatchId: batch.id,
              sourceSystem: adapter.sourceSystem,
              sourceIdentifier: record.sourceIdentifier,
              contentHash,
              normalizedRecord: record,
              applyStatus: "applied",
              medicationCatalogId: result.id,
            },
            runner,
          );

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
                importBatchId: batch.id,
                contentHash,
                action: result.action,
              },
              correlationId: batch.id,
            },
            runner,
          );
        } catch (err) {
          stats.errors++;
          errorMessages.push(
            `${record.sourceIdentifier}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }

      const persistedStats = buildPersistedBatchStats(
        stats,
        conflictSourceIdentifiers,
        parsed.filesProcessed,
        parsed.warnings,
      );

      await this.repo.completeBatch(
        batch.id,
        {
          status: stats.errors > 0 ? "failed" : "completed",
          stats: persistedStats,
          errorSummary: errorMessages.length
            ? errorMessages.slice(0, 5).join("; ")
            : null,
        },
        runner,
      );

      return {
        batchId: batch.id,
        sourceSystem: adapter.sourceSystem,
        sourceVersion: parsed.sourceVersion,
        dryRun: false,
        stats: persistedStats,
        conflictSourceIdentifiers,
        errorMessages,
        filesProcessed: parsed.filesProcessed,
        warnings: parsed.warnings,
      };
    });
  }

  /** Read-only simulation — no INSERT/UPDATE. */
  private async simulateDryRun(
    adapter: MedicationDataSourceAdapter,
    records: Awaited<
      ReturnType<MedicationDataSourceAdapter["parseFromFixtures"]>
    >["records"],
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
