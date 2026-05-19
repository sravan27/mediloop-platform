/**
 * Read access to medication_catalog for import + FHIR mirror handlers.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { MedicationCodeSystem } from "../../prescriptions/types/statuses.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";

type Querier = Pick<QueryRunner, "query">;

export interface MedicationCatalogRow {
  id: string;
  code: string;
  codeSystem: MedicationCodeSystem;
  name: string;
  activeSubstance: string | null;
  dosageForm: string | null;
  strength: string | null;
  isActive: boolean;
  atcCode: string | null;
  sourceSystem: MedicationSourceSystem | null;
  sourceIdentifier: string | null;
}

export class MedicationCatalogRepository {
  async findById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<MedicationCatalogRow | null> {
    const { rows } = await runner.query(
      `SELECT id::text AS id,
              code,
              code_system,
              name,
              active_substance,
              dosage_form,
              strength,
              is_active,
              atc_code,
              source_system,
              source_identifier
         FROM medication_catalog
        WHERE id = $1
        LIMIT 1`,
      [id],
    );
    if (!rows.length) return null;
    const r = rows[0] as Record<string, unknown>;
    return {
      id: String(r.id),
      code: String(r.code),
      codeSystem: String(r.code_system) as MedicationCodeSystem,
      name: String(r.name),
      activeSubstance: r.active_substance == null
        ? null
        : String(r.active_substance),
      dosageForm: r.dosage_form == null ? null : String(r.dosage_form),
      strength: r.strength == null ? null : String(r.strength),
      isActive: Boolean(r.is_active),
      atcCode: r.atc_code == null ? null : String(r.atc_code),
      sourceSystem: r.source_system == null
        ? null
        : String(r.source_system) as MedicationSourceSystem,
      sourceIdentifier: r.source_identifier == null
        ? null
        : String(r.source_identifier),
    };
  }
}

export const medicationCatalogRepository = new MedicationCatalogRepository();
