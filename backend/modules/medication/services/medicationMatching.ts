/**
 * Medication reference matching and package resolution.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { MedicationCodeSystem } from "../../prescriptions/types/statuses.ts";
import type { MedicationReference } from "../../prescriptions/medication/medicationLookupAdapter.ts";
import { defaultMedicationAdapter } from "../../prescriptions/medication/index.ts";
import {
  normalizeDosageForm,
  normalizeMedicationName,
  normalizeStrength,
} from "./medicationNormalization.ts";

export interface MedicationMatchInput {
  code?: string;
  codeSystem?: MedicationCodeSystem;
  name?: string;
  strength?: string | null;
  dosageForm?: string | null;
}

export type { PackageSizeResolution } from "./medicationPackageSize.ts";
export { resolvePackageSizeForRefillCalculation } from "./medicationPackageSize.ts";

export async function matchMedicationReference(
  input: MedicationMatchInput,
): Promise<MedicationReference | null> {
  if (input.code && input.codeSystem) {
    const exact = await defaultMedicationAdapter.findByCode(
      input.code,
      input.codeSystem,
    );
    if (exact) return exact;
  }
  if (input.name) {
    const results = await defaultMedicationAdapter.search({
      text: input.name,
      limit: 5,
    });
    if (!results.length) return null;
    const targetName = normalizeMedicationName(input.name);
    const targetStrength = normalizeStrength(input.strength);
    const targetForm = normalizeDosageForm(input.dosageForm);
    for (const candidate of results) {
      if (normalizeMedicationName(candidate.name) !== targetName) continue;
      if (
        targetStrength &&
        normalizeStrength(candidate.strength) !== targetStrength
      ) {
        continue;
      }
      if (
        targetForm &&
        normalizeDosageForm(candidate.dosageForm) !== targetForm
      ) {
        continue;
      }
      return candidate;
    }
    return results[0];
  }
  return null;
}

export async function findGenericAlternatives(
  genericGroupCode: string | null,
  options: { excludeCode?: string; limit?: number } = {},
): Promise<MedicationReference[]> {
  if (!genericGroupCode) return [];
  const limit = options.limit ?? 20;
  const { rows } = await postgresService.query(
    `SELECT id::text AS id, code, code_system, name::text AS name,
            active_substance, dosage_form, strength, route,
            box_size, unit, generic_group_code,
            is_generic, is_controlled, requires_secure_flow,
            country_code, reimbursement_rate, is_active, source, metadata
       FROM medication_catalog
      WHERE is_active = true
        AND generic_group_code = $1
        AND ($2::text IS NULL OR code != $2)
      ORDER BY is_generic DESC, name ASC
      LIMIT $3`,
    [genericGroupCode, options.excludeCode ?? null, limit],
  );
  return (rows as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    code: String(row.code),
    codeSystem: row.code_system as MedicationCodeSystem,
    name: String(row.name),
    activeSubstance: row.active_substance == null
      ? null
      : String(row.active_substance),
    dosageForm: row.dosage_form == null ? null : String(row.dosage_form),
    strength: row.strength == null ? null : String(row.strength),
    route: row.route == null ? null : String(row.route),
    boxSize: row.box_size == null ? null : Number(row.box_size),
    unit: row.unit == null ? null : String(row.unit),
    genericGroupCode: String(row.generic_group_code),
    isGeneric: Boolean(row.is_generic),
    isControlled: Boolean(row.is_controlled),
    requiresSecureFlow: Boolean(row.requires_secure_flow),
    countryCode: row.country_code == null
      ? null
      : (row.country_code as MedicationReference["countryCode"]),
    reimbursementRate: row.reimbursement_rate == null
      ? null
      : Number(row.reimbursement_rate),
    isActive: Boolean(row.is_active),
    source: String(row.source ?? "manual"),
    metadata: (row.metadata as Record<string, unknown>) ?? {},
  }));
}

