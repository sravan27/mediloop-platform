/**
 * Platform medication_catalog search for pharmacy operators.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { MedicationCodeSystem } from "../../prescriptions/types/statuses.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";
import type { PharmacyMedicationCatalogItem } from "../types/pharmacyMedicationCatalog.ts";
import { foldAccentsForSearch } from "../services/medicationNormalization.ts";

type Querier = Pick<QueryRunner, "query">;

export type MedicationCatalogSortKey = "name" | "substance" | "code";

export interface MedicationCatalogSearchFilters {
  search?: string;
  sourceSystem?: MedicationSourceSystem;
  prescriptionRequired?: boolean;
  securedPrescriptionRequired?: boolean;
  controlledSubstanceFlag?: boolean;
  countryCode?: string;
  dosageForm?: string;
  atcCode?: string;
  sortBy?: MedicationCatalogSortKey;
  sortDir?: "asc" | "desc";
  activeOnly?: boolean;
  limit?: number;
  offset?: number;
}

export class MedicationCatalogSearchRepository {
  async search(
    filters: MedicationCatalogSearchFilters,
    runner: Querier = postgresService,
  ): Promise<{ items: PharmacyMedicationCatalogItem[]; total: number }> {
    const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);
    const offset = Math.max(filters.offset ?? 0, 0);
    const params: unknown[] = [];
    const where: string[] = [];

    if (filters.activeOnly !== false) {
      where.push("is_active = true");
    }

    if (filters.sourceSystem) {
      params.push(filters.sourceSystem);
      where.push(`source_system = $${params.length}`);
    }

    if (filters.prescriptionRequired !== undefined) {
      params.push(filters.prescriptionRequired);
      where.push(`prescription_required = $${params.length}`);
    }

    if (filters.securedPrescriptionRequired === true) {
      where.push("(requires_secure_flow = true OR is_controlled = true)");
    } else if (filters.securedPrescriptionRequired === false) {
      where.push("(requires_secure_flow = false AND is_controlled = false)");
    }

    if (filters.controlledSubstanceFlag === true) {
      where.push("is_controlled = true");
    } else if (filters.controlledSubstanceFlag === false) {
      where.push("is_controlled = false");
    }

    if (filters.dosageForm?.trim()) {
      params.push(`%${filters.dosageForm.trim()}%`);
      where.push(`dosage_form ILIKE $${params.length}`);
    }

    if (filters.atcCode?.trim()) {
      params.push(`${filters.atcCode.trim().toUpperCase()}%`);
      where.push(`atc_code ILIKE $${params.length}`);
    }

    if (filters.countryCode) {
      params.push(filters.countryCode.toUpperCase());
      where.push(`country_code = $${params.length}`);
    }

    const search = filters.search?.trim();
    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      const folded = foldAccentsForSearch(search) || search.toLowerCase();
      params.push(`%${folded}%`);
      const pf = `$${params.length}`;
      where.push(
        `(
          name ILIKE ${p} OR normalized_display_name ILIKE ${p} OR code ILIKE ${p}
          OR active_substance ILIKE ${p} OR brand_name ILIKE ${p}
          OR unaccent(lower(COALESCE(name::text, ''))) ILIKE ${pf}
          OR unaccent(lower(COALESCE(normalized_display_name::text, ''))) ILIKE ${pf}
          OR unaccent(lower(COALESCE(active_substance, ''))) ILIKE ${pf}
          OR unaccent(lower(COALESCE(brand_name, ''))) ILIKE ${pf}
        )`,
      );
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const sortColumn = filters.sortBy === "substance"
      ? "active_substance"
      : filters.sortBy === "code"
      ? "code"
      : "normalized_display_name";
    const sortDir = filters.sortDir === "desc" ? "DESC" : "ASC";

    const countSql =
      `SELECT COUNT(*)::text AS total FROM medication_catalog ${whereSql}`;
    const listSql = `SELECT id::text AS medication_catalog_id,
                            code,
                            code_system,
                            source_system,
                            COALESCE(normalized_display_name, name) AS normalized_display_name,
                            brand_name,
                            generic_name,
                            active_substance,
                            strength,
                            dosage_form,
                            route,
                            package_unit_count,
                            package_unit_type,
                            atc_code,
                            prescription_required,
                            requires_secure_flow,
                            is_controlled,
                            marketing_authorization_status,
                            country_code,
                            language
                       FROM medication_catalog
                       ${whereSql}
                      ORDER BY ${sortColumn} ${sortDir} NULLS LAST, code ASC
                      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;

    const listParams = [...params, limit, offset];

    const [{ rows: countRows }, { rows }] = await Promise.all([
      runner.query(countSql, params),
      runner.query(listSql, listParams),
    ]);

    return {
      total: Number((countRows[0] as { total: string }).total),
      items: rows.map((r) => rowToPharmacyItem(r as Record<string, unknown>)),
    };
  }

  async getById(
    medicationCatalogId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyMedicationCatalogItem | null> {
    const { rows } = await runner.query(
      `SELECT id::text AS medication_catalog_id,
              code,
              code_system,
              source_system,
              COALESCE(normalized_display_name, name) AS normalized_display_name,
              brand_name,
              generic_name,
              active_substance,
              strength,
              dosage_form,
              route,
              package_unit_count,
              package_unit_type,
              atc_code,
              prescription_required,
              requires_secure_flow,
              is_controlled,
              marketing_authorization_status,
              country_code,
              language
         FROM medication_catalog
        WHERE id = $1::uuid AND is_active = true
        LIMIT 1`,
      [medicationCatalogId],
    );
    if (rows.length === 0) return null;
    return rowToPharmacyItem(rows[0] as Record<string, unknown>);
  }
}

function rowToPharmacyItem(
  row: Record<string, unknown>,
): PharmacyMedicationCatalogItem {
  const requiresSecureFlow = Boolean(row.requires_secure_flow);
  const isControlled = Boolean(row.is_controlled);
  return {
    medicationCatalogId: String(row.medication_catalog_id),
    code: String(row.code),
    codeSystem: String(row.code_system) as MedicationCodeSystem,
    sourceSystem: row.source_system == null
      ? null
      : String(row.source_system) as MedicationSourceSystem,
    normalizedDisplayName: String(row.normalized_display_name),
    brandName: row.brand_name == null ? null : String(row.brand_name),
    genericName: row.generic_name == null ? null : String(row.generic_name),
    activeSubstance: row.active_substance == null
      ? null
      : String(row.active_substance),
    strength: row.strength == null ? null : String(row.strength),
    dosageForm: row.dosage_form == null ? null : String(row.dosage_form),
    routeOfAdministration: row.route == null ? null : String(row.route),
    packageUnitCount: row.package_unit_count == null
      ? null
      : Number(row.package_unit_count),
    packageUnitType: row.package_unit_type == null
      ? null
      : String(row.package_unit_type),
    atcCode: row.atc_code == null ? null : String(row.atc_code),
    prescriptionRequired: Boolean(row.prescription_required),
    securedPrescriptionRequired: requiresSecureFlow || isControlled,
    controlledSubstanceFlag: isControlled,
    marketingAuthorizationStatus: row.marketing_authorization_status == null
      ? null
      : String(row.marketing_authorization_status),
    country: row.country_code == null
      ? null
      : String(row.country_code) as PharmacyMedicationCatalogItem["country"],
    language: row.language == null ? null : String(row.language),
  };
}

export const medicationCatalogSearchRepository =
  new MedicationCatalogSearchRepository();
