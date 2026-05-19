/**
 * Stable content hash for idempotent medication imports.
 */

import type { NormalizedMedicationRecord } from "../types/normalizedMedication.ts";

function canonicalize(record: NormalizedMedicationRecord): string {
  const subset = {
    code: record.code,
    codeSystem: record.codeSystem,
    sourceSystem: record.sourceSystem,
    sourceIdentifier: record.sourceIdentifier,
    name: record.name,
    activeSubstance: record.activeSubstance ?? null,
    strength: record.strength ?? null,
    dosageForm: record.dosageForm ?? null,
    atcCode: record.atcCode ?? null,
    boxSize: record.boxSize ?? null,
    packageUnitCount: record.packageUnitCount ?? null,
    isControlled: record.isControlled ?? false,
    prescriptionRequired: record.prescriptionRequired ?? false,
  };
  return JSON.stringify(subset);
}

export async function hashMedicationRecord(
  record: NormalizedMedicationRecord,
): Promise<string> {
  const data = new TextEncoder().encode(canonicalize(record));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
