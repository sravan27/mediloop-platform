/**
 * Write-path adapter for national / EU medication databank imports.
 *
 * Distinct from MedicationLookupAdapter (read path for prescribing UI).
 */

import type {
  MedicationImportReport,
  MedicationSourceSystem,
  NormalizedMedicationRecord,
} from "../types/normalizedMedication.ts";

export interface MedicationDataSourceParseResult {
  sourceVersion: string;
  records: NormalizedMedicationRecord[];
  filesProcessed?: string[];
  warnings?: string[];
  lineErrors?: string[];
}

export interface MedicationDataSourceAdapter {
  readonly sourceSystem: MedicationSourceSystem;
  readonly displayName: string;

  /** Whether this adapter may run in the current environment. */
  isEnabled(): boolean;

  /** Default version string when not inferable from payload (e.g. fixture date). */
  defaultSourceVersion(): string;

  /**
   * Parse medication records from fixtures or local files.
   * Phase 1: no network — callers pass paths or embedded JSON.
   */
  parseFromFixtures(input: {
    fixturePath?: string;
    fileDir?: string;
    sourceVersion?: string;
    records?: NormalizedMedicationRecord[];
  }): Promise<MedicationDataSourceParseResult>;

  /**
   * Optional: parse ANSM BDPM flat files from a directory (no network).
   */
  parseFromDirectory?(
    input: {
      fileDir: string;
      sourceVersion?: string;
      limit?: number;
    },
  ): Promise<MedicationDataSourceParseResult>;

  /**
   * Optional: compute stable hash for a normalized record (adapter may include
   * source-specific fields in canonical serialization).
   */
  hashRecord(record: NormalizedMedicationRecord): Promise<string>;
}
