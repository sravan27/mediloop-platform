/**
 * Operational import tuning — chunked apply, sampling, and bulk-load guards.
 */

import type { NormalizedMedicationRecord } from "../types/normalizedMedication.ts";

export const DEFAULT_IMPORT_CHUNK_SIZE = 500;
export const DEFAULT_IMPORT_PROGRESS_EVERY = 1_000;

export interface MedicationImportRunOptions {
  dryRun?: boolean;
  fixturePath?: string;
  fileDir?: string;
  sourceVersion?: string;
  createdBy?: string | null;
  /** Cap rows after parse (smoke / partial TEST loads). */
  limit?: number;
  /** Rows per database transaction during apply (default 500). */
  chunkSize?: number;
  /** Console progress interval in rows (default 1000). */
  progressEvery?: number;
  /** Skip domain_events outbox rows (recommended for full BDPM bulk). */
  disableOutbox?: boolean;
  /** Drop parsed rows with is_active=false before apply. */
  onlyActive?: boolean;
  /** Resume a failed apply batch — skips source_identifiers already recorded on that batch. */
  resumeBatchId?: string;
  /** Use an existing batch row (status running) created before async/dashboard import. */
  batchId?: string;
  /** Keep only rows whose BDPM CIS code is in this list (partial TEST loads). */
  cisCodes?: string[];
}

export interface PreparedImportRecords {
  records: NormalizedMedicationRecord[];
  excludedInactive: number;
  excludedByLimit: number;
  excludedByCisFilter: number;
}

export function resolveChunkSize(options: MedicationImportRunOptions): number {
  const n = options.chunkSize ?? DEFAULT_IMPORT_CHUNK_SIZE;
  return Math.min(Math.max(Math.floor(n), 1), 5_000);
}

export function resolveProgressEvery(options: MedicationImportRunOptions): number {
  const n = options.progressEvery ?? DEFAULT_IMPORT_PROGRESS_EVERY;
  return Math.min(Math.max(Math.floor(n), 1), 100_000);
}

export function isOutboxDisabledForImport(
  options: MedicationImportRunOptions,
): boolean {
  if (options.disableOutbox === true) return true;
  if (options.disableOutbox === false) return false;
  const env = (Deno.env.get("MEDICATION_IMPORT_DISABLE_OUTBOX") ?? "")
    .toLowerCase();
  return env === "1" || env === "true";
}

export function prepareImportRecords(
  records: NormalizedMedicationRecord[],
  options: Pick<
    MedicationImportRunOptions,
    "limit" | "onlyActive" | "cisCodes"
  >,
): PreparedImportRecords {
  let filtered = records;
  let excludedInactive = 0;
  let excludedByCisFilter = 0;

  const cisCodes = options.cisCodes?.map((c) => c.trim()).filter(Boolean);
  if (cisCodes?.length) {
    const allowed = new Set(cisCodes);
    const before = filtered.length;
    filtered = filtered.filter((r) => {
      const cis = r.metadata?.cisCode;
      return typeof cis === "string" && allowed.has(cis);
    });
    excludedByCisFilter = before - filtered.length;
  }

  if (options.onlyActive) {
    const before = filtered.length;
    filtered = filtered.filter((r) => r.isActive !== false);
    excludedInactive = before - filtered.length;
  }

  let excludedByLimit = 0;
  const limit = options.limit;
  if (limit != null && limit > 0 && filtered.length > limit) {
    excludedByLimit = filtered.length - limit;
    filtered = filtered.slice(0, limit);
  }

  return { records: filtered, excludedInactive, excludedByLimit, excludedByCisFilter };
}
