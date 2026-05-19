/**
 * Medication databank import — dry-run, idempotent apply, fixture-only Phase 1.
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
import { withTransaction } from "../../../shared/services/transaction.ts";

export class MedicationImportService {
  constructor(
    private readonly repo: MedicationImportRepository = medicationImportRepository,
  ) {}

  /**
   * Parse fixtures and hash records only — no database connection required.
   */
  async runParseOnly(
    adapter: MedicationDataSourceAdapter,
    options: { fixturePath?: string } = {},
  ): Promise<MedicationImportReport> {
    const parsed = await adapter.parseFromFixtures({
      fixturePath: options.fixturePath,
    });
    const stats: MedicationImportBatchStats = {
      parsed: parsed.records.length,
      inserted: parsed.records.length,
      updated: 0,
      skipped: 0,
      conflicts: 0,
      errors: 0,
    };
    return {
      batchId: "parse-only-no-database",
      sourceSystem: adapter.sourceSystem,
      sourceVersion: parsed.sourceVersion,
      dryRun: true,
      stats,
      conflictSourceIdentifiers: [],
      errorMessages: [],
    };
  }

  async runImport(
    adapter: MedicationDataSourceAdapter,
    options: {
      dryRun?: boolean;
      fixturePath?: string;
      createdBy?: string | null;
    } = {},
  ): Promise<MedicationImportReport> {
    if (!adapter.isEnabled()) {
      throw new Error(`Adapter ${adapter.sourceSystem} is not enabled.`);
    }

    const parsed = await adapter.parseFromFixtures({
      fixturePath: options.fixturePath,
    });
    const dryRun = options.dryRun ?? false;

    const stats: MedicationImportBatchStats = {
      parsed: parsed.records.length,
      inserted: 0,
      updated: 0,
      skipped: 0,
      conflicts: 0,
      errors: 0,
    };
    const conflictSourceIdentifiers: string[] = [];
    const errorMessages: string[] = [];

    return await withTransaction(async (runner) => {
      const batch = await this.repo.createBatch(
        {
          sourceSystem: adapter.sourceSystem,
          sourceVersion: parsed.sourceVersion,
          dryRun,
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
            if (!dryRun) {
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
            }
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
            if (!dryRun) {
              await this.repo.insertSourceRecord(
                {
                  importBatchId: batch.id,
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
            }
            continue;
          }

          if (dryRun) {
            stats.inserted++;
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
        } catch (err) {
          stats.errors++;
          errorMessages.push(
            `${record.sourceIdentifier}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }

      await this.repo.completeBatch(
        batch.id,
        {
          status: stats.errors > 0 ? "failed" : "completed",
          stats,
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
        dryRun,
        stats,
        conflictSourceIdentifiers,
        errorMessages,
      };
    });
  }
}

export const medicationImportService = new MedicationImportService();
