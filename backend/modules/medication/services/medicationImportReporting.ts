/**
 * Medication import reporting helpers — batch shaping and payload redaction.
 */

import type { NormalizedMedicationRecord } from "../types/normalizedMedication.ts";
import type {
  MedicationImportBatchListItem,
  MedicationSourceRecordSummary,
} from "../types/medicationImportReporting.ts";
import type {
  MedicationImportBatchStats,
  MedicationImportReport,
} from "../types/normalizedMedication.ts";

export function summarizeNormalizedRecord(
  record: NormalizedMedicationRecord | null | undefined,
): MedicationSourceRecordSummary {
  if (!record) {
    return { code: "", codeSystem: "CIP13", name: "(unknown)" };
  }
  return {
    code: record.code,
    codeSystem: record.codeSystem,
    name: record.normalizedDisplayName ?? record.name,
    activeSubstance: record.activeSubstance ?? null,
    atcCode: record.atcCode ?? null,
    strength: record.strength ?? null,
  };
}

export function batchStatsMeta(stats: MedicationImportBatchStats) {
  return {
    filesProcessed: stats.filesProcessed ?? [],
    warnings: stats.warnings ?? [],
    conflictSourceIdentifiers: stats.conflictSourceIdentifiers ?? [],
    conflictCount: stats.conflicts ??
      (stats.conflictSourceIdentifiers?.length ?? 0),
  };
}

export function buildPersistedBatchStats(
  stats: MedicationImportBatchStats,
  conflictSourceIdentifiers: string[],
  filesProcessed?: string[],
  warnings?: string[],
): MedicationImportBatchStats {
  return {
    ...stats,
    filesProcessed: filesProcessed ?? stats.filesProcessed ?? [],
    warnings: warnings ?? stats.warnings ?? [],
    conflictSourceIdentifiers: conflictSourceIdentifiers.length
      ? conflictSourceIdentifiers
      : stats.conflictSourceIdentifiers ?? [],
    conflicts: stats.conflicts || conflictSourceIdentifiers.length,
  };
}

export function toBatchListItem(row: {
  id: string;
  sourceSystem: MedicationImportBatchListItem["sourceSystem"];
  sourceVersion: string;
  dryRun: boolean;
  status: string;
  stats: MedicationImportBatchStats;
  errorSummary: string | null;
  startedAt: string;
  completedAt: string | null;
  createdBy: string | null;
}): MedicationImportBatchListItem {
  const meta = batchStatsMeta(row.stats);
  const rollback = row.stats.rollback;
  return {
    id: row.id,
    sourceSystem: row.sourceSystem,
    sourceVersion: row.sourceVersion,
    dryRun: row.dryRun,
    runMode: row.dryRun ? "dry_run" : "apply",
    status: row.status,
    stats: row.stats,
    filesProcessed: meta.filesProcessed,
    warnings: meta.warnings,
    conflictCount: meta.conflictCount,
    conflictSourceIdentifiers: meta.conflictSourceIdentifiers,
    errorSummary: row.errorSummary,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    createdBy: row.createdBy,
    rollbackDeactivated: rollback?.marker === "deactivated_by_rollback",
    rollback,
  };
}

/** CLI / stdout JSON report (stable keys for ops tooling). */
export function formatMedicationImportCliReport(
  report: MedicationImportReport,
): Record<string, unknown> {
  const conflicts = report.conflictSourceIdentifiers ?? [];
  return {
    batchId: report.batchId,
    sourceSystem: report.sourceSystem,
    sourceVersion: report.sourceVersion,
    dryRun: report.dryRun,
    runMode: report.dryRun ? "dry_run" : "apply",
    stats: report.stats,
    filesProcessed: report.filesProcessed ?? report.stats.filesProcessed ?? [],
    warnings: report.warnings ?? report.stats.warnings ?? [],
    conflicts: {
      count: report.stats.conflicts || conflicts.length,
      sourceIdentifiers: conflicts,
    },
    errors: {
      count: report.stats.errors,
      messages: report.errorMessages,
    },
  };
}
