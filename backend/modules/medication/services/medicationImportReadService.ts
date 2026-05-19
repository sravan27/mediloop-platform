/**
 * Read-only medication import reporting for superadmin operators.
 */

import {
  MedicationImportRepository,
  medicationImportRepository,
} from "../repositories/medicationImportRepository.ts";
import type {
  MedicationImportBatchDetail,
  MedicationImportBatchListItem,
  MedicationImportConflictDetail,
  MedicationSourceRecordListItem,
} from "../types/medicationImportReporting.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";
import {
  summarizeNormalizedRecord,
  toBatchListItem,
} from "./medicationImportReporting.ts";

export class MedicationImportReadService {
  constructor(
    private readonly repo: MedicationImportRepository = medicationImportRepository,
  ) {}

  async listBatches(input: {
    limit?: number;
    offset?: number;
    sourceSystem?: MedicationSourceSystem;
  }): Promise<{ batches: MedicationImportBatchListItem[]; total: number }> {
    const { batches, total } = await this.repo.listBatches(input);
    return {
      total,
      batches: batches.map((b) => toBatchListItem(b)),
    };
  }

  async getBatchDetail(batchId: string): Promise<MedicationImportBatchDetail | null> {
    const batch = await this.repo.getBatchById(batchId);
    if (!batch) return null;

    const conflictRows = await this.repo.listConflictsForBatch(batchId);
    const conflicts: MedicationImportConflictDetail[] = conflictRows.map((r) => ({
      sourceIdentifier: r.sourceIdentifier,
      contentHash: r.contentHash,
      errorMessage: r.errorMessage,
      medicationCatalogId: r.medicationCatalogId,
      summary: summarizeNormalizedRecord(r.normalizedRecord),
    }));

    return {
      ...toBatchListItem(batch),
      conflicts,
    };
  }

  async listSourceRecords(
    batchId: string,
    input: {
      applyStatus?: "pending" | "applied" | "skipped" | "conflict" | "error";
      limit?: number;
      offset?: number;
    },
  ): Promise<{ records: MedicationSourceRecordListItem[]; total: number } | null> {
    const batch = await this.repo.getBatchById(batchId);
    if (!batch) return null;

    const { records, total } = await this.repo.listSourceRecordsForBatch(
      batchId,
      input,
    );

    return {
      total,
      records: records.map((r) => ({
        id: r.id,
        sourceSystem: r.sourceSystem,
        sourceIdentifier: r.sourceIdentifier,
        contentHash: r.contentHash,
        applyStatus: r.applyStatus,
        errorMessage: r.errorMessage,
        medicationCatalogId: r.medicationCatalogId,
        createdAt: r.createdAt,
        summary: summarizeNormalizedRecord(r.normalizedRecord),
      })),
    };
  }
}

export const medicationImportReadService = new MedicationImportReadService();
