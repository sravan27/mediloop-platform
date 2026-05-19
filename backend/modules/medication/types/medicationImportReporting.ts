/**
 * Operator-facing medication import reporting types (no raw source payloads by default).
 */

import type {
  MedicationImportBatchStats,
  MedicationSourceRecordApplyStatus,
  MedicationSourceSystem,
} from "./normalizedMedication.ts";

export interface MedicationImportBatchListItem {
  id: string;
  sourceSystem: MedicationSourceSystem;
  sourceVersion: string;
  dryRun: boolean;
  runMode: "dry_run" | "apply";
  status: string;
  stats: MedicationImportBatchStats;
  filesProcessed: string[];
  warnings: string[];
  conflictCount: number;
  conflictSourceIdentifiers: string[];
  errorSummary: string | null;
  startedAt: string;
  completedAt: string | null;
  createdBy: string | null;
  /** Present when batch was rolled back via deactivate-medication-import-batch CLI. */
  rollbackDeactivated: boolean;
  rollback?: MedicationImportBatchStats["rollback"];
}

export interface MedicationImportBatchDetail extends MedicationImportBatchListItem {
  conflicts: MedicationImportConflictDetail[];
}

export interface MedicationImportConflictDetail {
  sourceIdentifier: string;
  contentHash: string;
  errorMessage: string | null;
  medicationCatalogId: string | null;
  summary: MedicationSourceRecordSummary;
}

export interface MedicationSourceRecordSummary {
  code: string;
  codeSystem: string;
  name: string;
  activeSubstance?: string | null;
  atcCode?: string | null;
  strength?: string | null;
}

export interface MedicationSourceRecordListItem {
  id: string;
  sourceSystem: MedicationSourceSystem;
  sourceIdentifier: string;
  contentHash: string;
  applyStatus: MedicationSourceRecordApplyStatus;
  errorMessage: string | null;
  medicationCatalogId: string | null;
  createdAt: string;
  summary: MedicationSourceRecordSummary;
}
