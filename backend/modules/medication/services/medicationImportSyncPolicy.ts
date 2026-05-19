/**
 * Idempotent medication import sync decisions (apply + dry-run).
 */

import type { NormalizedMedicationRecord } from "../types/normalizedMedication.ts";

export type MedicationImportSyncAction =
  | "skip"
  | "insert"
  | "update"
  | "conflict";

export interface CatalogImportLookup {
  id: string;
  contentHashHint: string | null;
  sourceIdentifier: string | null;
  metadata: Record<string, unknown>;
  isActive: boolean;
}

export interface MedicationImportSyncDecision {
  action: MedicationImportSyncAction;
  conflictReason?: string;
}

/** Metadata keys that block automated overwrite of catalog fields. */
export const PROTECTED_CATALOG_METADATA_KEYS = [
  "manualOverride",
  "importLocked",
  "curatedDisplayName",
] as const;

export function isManualImportProtected(
  metadata: Record<string, unknown> | null | undefined,
): boolean {
  if (!metadata) return false;
  if (metadata.manualOverride === true) return true;
  if (metadata.importLocked === true) return true;
  return false;
}

function catalogContentHash(
  catalog: CatalogImportLookup,
): string | null {
  if (catalog.contentHashHint?.trim()) {
    return catalog.contentHashHint.trim();
  }
  const fromMeta = catalog.metadata?.lastContentHash;
  return typeof fromMeta === "string" && fromMeta.trim()
    ? fromMeta.trim()
    : null;
}

/** Catalog already reflects this import hash (source history may be out of order). */
export function catalogMatchesImportContentHash(
  contentHash: string,
  record: NormalizedMedicationRecord,
  catalog: CatalogImportLookup,
): boolean {
  const catalogHash = catalogContentHash(catalog);
  if (!catalogHash || catalogHash !== contentHash) return false;

  const existingSourceId = catalog.sourceIdentifier?.trim() || null;
  const incomingSourceId = record.sourceIdentifier.trim();
  if (existingSourceId && existingSourceId !== incomingSourceId) {
    return false;
  }
  return true;
}

export function mergeCatalogMetadataForImport(
  existing: Record<string, unknown> | null | undefined,
  incoming: Record<string, unknown> | undefined,
  contentHash: string,
): Record<string, unknown> {
  const base = { ...(existing ?? {}) };
  const merged: Record<string, unknown> = {
    ...base,
    ...(incoming ?? {}),
    lastContentHash: contentHash,
  };
  for (const key of PROTECTED_CATALOG_METADATA_KEYS) {
    if (base[key] !== undefined) {
      merged[key] = base[key];
    }
  }
  return merged;
}

/**
 * Decide how one normalized row should be applied.
 *
 * - skip: latest source_records hash matches, or catalog already at this hash
 * - insert: no catalog row for (code, code_system)
 * - update: hash changed and catalog may be updated safely
 * - conflict: manual protection or source_identifier mismatch on same code
 */
export function evaluateMedicationImportSync(input: {
  contentHash: string;
  previousSourceHash: string | null;
  record: NormalizedMedicationRecord;
  catalog: CatalogImportLookup | null;
}): MedicationImportSyncDecision {
  const { contentHash, previousSourceHash, record, catalog } = input;

  if (previousSourceHash === contentHash) {
    return { action: "skip" };
  }

  if (!catalog) {
    return { action: "insert" };
  }

  if (catalogMatchesImportContentHash(contentHash, record, catalog)) {
    return { action: "skip" };
  }

  if (isManualImportProtected(catalog.metadata)) {
    return {
      action: "conflict",
      conflictReason:
        "Catalog row is manually protected (metadata.manualOverride or importLocked).",
    };
  }

  const existingSourceId = catalog.sourceIdentifier?.trim() || null;
  const incomingSourceId = record.sourceIdentifier.trim();
  if (
    existingSourceId &&
    existingSourceId !== incomingSourceId
  ) {
    return {
      action: "conflict",
      conflictReason:
        `Catalog code ${record.codeSystem}:${record.code} is tied to source ${existingSourceId}, not ${incomingSourceId}.`,
    };
  }

  return { action: "update" };
}
