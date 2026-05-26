/**
 * Platform medication_catalog search for pharmacy operators.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { MedicationCodeSystem } from "../../prescriptions/types/statuses.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";
import {
  ALL_MEDICATION_CATALOG_SUBCATEGORIES,
  MEDICATION_CATALOG_CATEGORY_TREE,
} from "../catalog/medicationCatalogCategoryTree.ts";
import type { MedicationCatalogSubcategory } from "../catalog/medicationCatalogCategoryTree.ts";
import type {
  MedicationCatalogFacets,
  MedicationCatalogSegment,
} from "../types/medicationCatalogSegment.ts";
import type { PharmacyMedicationCatalogItem } from "../types/pharmacyMedicationCatalog.ts";
import {
  buildMedicationCatalogWhereClause,
  type MedicationCatalogFilterInput,
} from "./medicationCatalogWhereClause.ts";
import { buildMedicationPrescribingHint } from "../services/medicationPrescribingHints.ts";

type Querier = Pick<QueryRunner, "query">;

export type MedicationCatalogSortKey = "name" | "substance" | "code";

export interface MedicationCatalogSearchFilters extends MedicationCatalogFilterInput {
  sortBy?: MedicationCatalogSortKey;
  sortDir?: "asc" | "desc";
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
    const { where, params } = buildMedicationCatalogWhereClause(filters);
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
                            is_otc,
                            is_parapharmacy,
                            is_marketplace_eligible,
                            marketplace_block_reason,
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

  /** Segment + subcategory counts for sidebar (excludes segment/subcategory filters). */
  async countFacets(
    filters: MedicationCatalogFilterInput,
    runner: Querier = postgresService,
  ): Promise<MedicationCatalogFacets> {
    const { where, params } = buildMedicationCatalogWhereClause({
      ...filters,
      catalogSegment: undefined,
      catalogSubcategory: undefined,
      prescriptionRequired: undefined,
      securedPrescriptionRequired: undefined,
      controlledSubstanceFlag: undefined,
    });
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const subSelects = ALL_MEDICATION_CATALOG_SUBCATEGORIES.map(
      (sub) =>
        `COUNT(*) FILTER (WHERE ${sub.conditionSql})::int AS sub_${sub.key}`,
    ).join(",\n         ");

    const { rows } = await runner.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE is_parapharmacy = false)::int AS pharmacy,
         COUNT(*) FILTER (WHERE is_parapharmacy = true)::int AS parapharmacy,
         COUNT(*) FILTER (
           WHERE is_marketplace_eligible = true AND marketplace_block_reason IS NULL
         )::int AS marketplace_eligible,
         ${subSelects}
       FROM medication_catalog
       ${whereSql}`,
      params,
    );

    const row = rows[0] as Record<string, number>;

    const segments = {
      pharmacy: { total: Number(row.pharmacy ?? 0), subcategories: {} },
      parapharmacy: { total: Number(row.parapharmacy ?? 0), subcategories: {} },
    } as MedicationCatalogFacets["segments"];

    for (const cat of MEDICATION_CATALOG_CATEGORY_TREE) {
      for (const sub of cat.subcategories) {
        const count = Number(row[`sub_${sub.key}`] ?? 0);
        segments[cat.segment].subcategories[sub.key as MedicationCatalogSubcategory] =
          count;
      }
    }

    return {
      total: Number(row.total ?? 0),
      pharmacy: Number(row.pharmacy ?? 0),
      parapharmacy: Number(row.parapharmacy ?? 0),
      marketplaceEligible: Number(row.marketplace_eligible ?? 0),
      segments,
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
              is_otc,
              is_parapharmacy,
              is_marketplace_eligible,
              marketplace_block_reason,
              marketing_authorization_status,
              country_code,
              language,
              metadata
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
    isOtc: Boolean(row.is_otc),
    isParapharmacy: Boolean(row.is_parapharmacy),
    isMarketplaceEligible: Boolean(row.is_marketplace_eligible) &&
      row.marketplace_block_reason == null,
    marketplaceBlockReason: row.marketplace_block_reason == null
      ? null
      : String(row.marketplace_block_reason),
    marketingAuthorizationStatus: row.marketing_authorization_status == null
      ? null
      : String(row.marketing_authorization_status),
    country: row.country_code == null
      ? null
      : String(row.country_code) as PharmacyMedicationCatalogItem["country"],
    language: row.language == null ? null : String(row.language),
    prescribingHint: buildMedicationPrescribingHint({
      dosageForm: row.dosage_form == null ? null : String(row.dosage_form),
      route: row.route == null ? null : String(row.route),
      strength: row.strength == null ? null : String(row.strength),
      packageUnitType: row.package_unit_type == null
        ? null
        : String(row.package_unit_type),
      packageUnitCount: row.package_unit_count == null
        ? null
        : Number(row.package_unit_count),
      activeSubstance: row.active_substance == null
        ? null
        : String(row.active_substance),
      metadata: row.metadata as Record<string, unknown> | null | undefined,
    }),
  };
}

export const medicationCatalogSearchRepository =
  new MedicationCatalogSearchRepository();
