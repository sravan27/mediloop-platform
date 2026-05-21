/**
 * Normalized medication record — import adapter output shape.
 * Maps to medication_catalog columns + metadata overflow.
 */

import type { CountryCode, MedicationCodeSystem } from "../../prescriptions/types/statuses.ts";

export type MedicationSourceSystem =
  | "BDPM"
  | "EMA"
  | "CNS_LU"
  | "VIDAL"
  | "INTERNAL";

export type MarketingAuthorizationStatus =
  | "authorized"
  | "suspended"
  | "withdrawn"
  | "unknown";

export interface NormalizedMedicationRecord {
  /** Operational code (CIS, CIP13, LU code, etc.). */
  code: string;
  codeSystem: MedicationCodeSystem;
  sourceSystem: MedicationSourceSystem;
  /** Stable id within source dataset (e.g. CIS code, EMA product number). */
  sourceIdentifier: string;

  name: string;
  normalizedDisplayName?: string | null;
  brandName?: string | null;
  genericName?: string | null;
  activeSubstance?: string | null;
  dosageForm?: string | null;
  strength?: string | null;
  route?: string | null;

  boxSize?: number | null;
  unit?: string | null;
  packageUnitCount?: number | null;
  packageUnitType?: string | null;

  atcCode?: string | null;
  emaProductNumber?: string | null;
  genericGroupCode?: string | null;

  isGeneric?: boolean;
  isControlled?: boolean;
  requiresSecureFlow?: boolean;
  prescriptionRequired?: boolean;
  /** Explicit catalog classification (import adapter / metadata productClass). */
  isOtc?: boolean;
  isParapharmacy?: boolean;

  countryCode?: CountryCode | null;
  language?: string | null;
  reimbursementRate?: number | null;
  marketingAuthorizationStatus?: MarketingAuthorizationStatus | null;

  isActive?: boolean;
  metadata?: Record<string, unknown>;
}

export type MedicationSourceRecordApplyStatus =
  | "pending"
  | "applied"
  | "skipped"
  | "conflict"
  | "error";

/** Recorded on import batch `stats` when a rollback CLI deactivates catalog rows. */
export interface MedicationImportBatchRollbackMeta {
  deactivatedAt: string;
  reason: string;
  affectedCatalogCount: number;
  fhirEventsEmitted: number;
  marker: "deactivated_by_rollback";
}

export interface MedicationImportBatchStats {
  parsed: number;
  inserted: number;
  updated: number;
  skipped: number;
  conflicts: number;
  errors: number;
  /** Persisted on batch row `stats` JSONB for operator reporting. */
  filesProcessed?: string[];
  warnings?: string[];
  conflictSourceIdentifiers?: string[];
  rollback?: MedicationImportBatchRollbackMeta;
}

export interface MedicationImportReport {
  batchId: string;
  sourceSystem: MedicationSourceSystem;
  sourceVersion: string;
  dryRun: boolean;
  stats: MedicationImportBatchStats;
  conflictSourceIdentifiers: string[];
  errorMessages: string[];
  filesProcessed?: string[];
  warnings?: string[];
}
