/**
 * Controlled rollback for a medication import batch — soft-deactivates catalog rows
 * tied to the batch without deleting audit data or FHIR resource links.
 */

import {
  MedicationImportRepository,
  medicationImportRepository,
} from "../repositories/medicationImportRepository.ts";
import {
  OutboxRepository,
  outboxRepository,
} from "../../shared/events/outboxRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import type { MedicationImportBatchRollbackMeta } from "../types/normalizedMedication.ts";
import { isMedicationFhirMirrorActive } from "../fhir/fhirMedicationMirrorConfig.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface MedicationBatchDeactivationRunOptions {
  batchId: string;
  reason: string;
  /** Default true — preview only, no DB writes. */
  dryRun?: boolean;
  /** Explicit apply; required for writes. */
  apply?: boolean;
  /** When true, append outbox events if FHIR medication mirror is active. */
  emitFhirEvents?: boolean;
}

export interface MedicationBatchDeactivationReport {
  batchId: string;
  dryRun: boolean;
  apply: boolean;
  reason: string;
  affectedCatalogCount: number;
  affectedSourceRecordCount: number;
  affectedCodes: Array<{ code: string; codeSystem: string; name: string }>;
  fhirEventsEmitted: number;
  warnings: string[];
  errors: string[];
}

export type MedicationBatchDeactivationTransactionFn = <T>(
  fn: (runner: QueryRunner) => Promise<T>,
) => Promise<T>;

export class MedicationImportBatchDeactivationService {
  constructor(
    private readonly repo: MedicationImportRepository = medicationImportRepository,
    private readonly outbox: OutboxRepository = outboxRepository,
    private readonly runInTransaction: MedicationBatchDeactivationTransactionFn =
      withTransaction,
  ) {}

  async run(
    options: MedicationBatchDeactivationRunOptions,
  ): Promise<MedicationBatchDeactivationReport> {
    const report: MedicationBatchDeactivationReport = {
      batchId: options.batchId.trim(),
      dryRun: options.apply !== true,
      apply: options.apply === true,
      reason: options.reason.trim(),
      affectedCatalogCount: 0,
      affectedSourceRecordCount: 0,
      affectedCodes: [],
      fhirEventsEmitted: 0,
      warnings: [],
      errors: [],
    };

    if (!report.reason) {
      report.errors.push("Non-empty --reason is required.");
      return report;
    }

    if (!UUID_RE.test(report.batchId)) {
      report.errors.push("Invalid --batch-id (expected UUID).");
      return report;
    }

    const batch = await this.repo.getBatchById(report.batchId);
    if (!batch) {
      report.errors.push(`Import batch not found: ${report.batchId}`);
      return report;
    }

    if (batch.dryRun) {
      report.errors.push(
        "Batch was a dry-run import and has no catalog writes to roll back.",
      );
      return report;
    }

    if (batch.status === "running") {
      report.errors.push(
        "Batch is still running; wait for import completion before rollback.",
      );
      return report;
    }

    const catalogWrites = (batch.stats.inserted ?? 0) + (batch.stats.updated ?? 0);
    if (catalogWrites === 0) {
      report.errors.push(
        "Batch has no catalog inserts or updates (inserted=0, updated=0); nothing to deactivate.",
      );
      return report;
    }

    const [catalogRows, appliedSourceCount] = await Promise.all([
      this.repo.listCatalogRowsForBatchRollback(report.batchId),
      this.repo.countAppliedSourceRecordsForBatch(report.batchId),
    ]);

    report.affectedSourceRecordCount = appliedSourceCount;

    const toDeactivate = catalogRows.filter((r) => r.isActive);
    report.affectedCatalogCount = toDeactivate.length;
    report.affectedCodes = catalogRows.map((r) => ({
      code: r.code,
      codeSystem: r.codeSystem,
      name: r.name,
    }));

    if (catalogRows.length === 0) {
      report.warnings.push(
        "No catalog rows linked to this batch (source records or import_batch_id).",
      );
    } else if (toDeactivate.length === 0) {
      report.warnings.push(
        "All linked catalog rows are already inactive; apply would be a no-op for catalog state.",
      );
    }

    if (batch.stats.rollback?.marker === "deactivated_by_rollback") {
      report.warnings.push(
        "Batch was previously marked deactivated_by_rollback; apply is idempotent for remaining active rows.",
      );
    }

    const wantFhirEvents = options.emitFhirEvents === true;
    if (wantFhirEvents && !isMedicationFhirMirrorActive()) {
      report.warnings.push(
        "FHIR medication mirror is not active (FHIR_ENABLED and MEDICATION_FHIR_MIRROR_ENABLED); no outbox events will be emitted.",
      );
    }

    if (report.dryRun) {
      return report;
    }

    const emitFhir = wantFhirEvents && isMedicationFhirMirrorActive();

    try {
      const deactivated = await this.runInTransaction(async (runner) => {
        const ids = toDeactivate.map((r) => r.id);
        const updated = await this.repo.deactivateCatalogRowsByIds(
          {
            catalogIds: ids,
            importBatchId: report.batchId,
            reason: report.reason,
          },
          runner,
        );

        let fhirEmitted = 0;
        if (emitFhir) {
          for (const row of updated) {
            await this.outbox.appendEvent(
              {
                eventType: "medication.catalog.deactivated",
                aggregateType: "medication_catalog",
                aggregateId: row.id,
                tenantId: null,
                payload: {
                  catalogId: row.id,
                  code: row.code,
                  codeSystem: row.codeSystem,
                  importBatchId: report.batchId,
                  action: "deactivated",
                  reason: report.reason,
                },
                correlationId: report.batchId,
              },
              runner,
            );
            fhirEmitted++;
          }
        }

        const rollbackMeta: MedicationImportBatchRollbackMeta = {
          deactivatedAt: new Date().toISOString(),
          reason: report.reason,
          affectedCatalogCount: updated.length,
          fhirEventsEmitted: fhirEmitted,
          marker: "deactivated_by_rollback",
        };

        const mergedStats = {
          ...batch.stats,
          rollback: rollbackMeta,
        };

        const errorSummary =
          `[rollback] deactivated_by_rollback: ${report.reason} (${updated.length} catalog row(s))`;

        await this.repo.finalizeBatchRollback(
          report.batchId,
          { stats: mergedStats, errorSummary },
          runner,
        );

        return { updated, fhirEmitted };
      });

      report.affectedCatalogCount = deactivated.updated.length;
      report.fhirEventsEmitted = deactivated.fhirEmitted;
    } catch (err) {
      report.errors.push(
        err instanceof Error ? err.message : String(err),
      );
    }

    return report;
  }
}

export const medicationImportBatchDeactivationService =
  new MedicationImportBatchDeactivationService();

export function formatMedicationBatchDeactivationReport(
  report: MedicationBatchDeactivationReport,
): Record<string, unknown> {
  return {
    batchId: report.batchId,
    dryRun: report.dryRun,
    apply: report.apply,
    reason: report.reason,
    affectedCatalogCount: report.affectedCatalogCount,
    affectedSourceRecordCount: report.affectedSourceRecordCount,
    affectedCodes: report.affectedCodes,
    fhirEventsEmitted: report.fhirEventsEmitted,
    warnings: report.warnings,
    errors: report.errors,
  };
}
