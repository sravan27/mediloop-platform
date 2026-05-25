/**
 * Shared WHERE builder for medication_catalog search + facet counts.
 */

import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";
import type { MedicationCatalogSubcategory } from "../catalog/medicationCatalogCategoryTree.ts";
import {
  findSubcategoryDef,
  segmentForSubcategory,
} from "../catalog/medicationCatalogCategoryTree.ts";
import type { MedicationCatalogSegment } from "../types/medicationCatalogSegment.ts";
import { foldAccentsForSearch } from "../services/medicationNormalization.ts";

export interface MedicationCatalogFilterInput {
  search?: string;
  sourceSystem?: MedicationSourceSystem;
  catalogSegment?: MedicationCatalogSegment;
  catalogSubcategory?: MedicationCatalogSubcategory;
  prescriptionRequired?: boolean;
  securedPrescriptionRequired?: boolean;
  controlledSubstanceFlag?: boolean;
  countryCode?: string;
  /** When set, overrides single countryCode (IN filter). */
  countryCodes?: string[];
  dosageForm?: string;
  atcCode?: string;
  activeOnly?: boolean;
}

export function buildMedicationCatalogWhereClause(
  filters: MedicationCatalogFilterInput,
): { where: string[]; params: unknown[] } {
  const params: unknown[] = [];
  const where: string[] = [];

  if (filters.activeOnly !== false) {
    where.push("is_active = true");
  }

  const subDef = filters.catalogSubcategory
    ? findSubcategoryDef(filters.catalogSubcategory)
    : undefined;
  const segment = filters.catalogSegment ??
    (filters.catalogSubcategory
      ? segmentForSubcategory(filters.catalogSubcategory)
      : undefined);

  if (subDef) {
    where.push(`(${subDef.conditionSql})`);
  } else if (segment === "pharmacy") {
    where.push("is_parapharmacy = false");
  } else if (segment === "parapharmacy") {
    where.push("is_parapharmacy = true");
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

  const countryCodes = (filters.countryCodes?.length
    ? filters.countryCodes
    : filters.countryCode
    ? [filters.countryCode]
    : []
  ).map((c) => c.trim().toUpperCase()).filter(Boolean);

  if (countryCodes.length === 1) {
    params.push(countryCodes[0]);
    where.push(`country_code = $${params.length}`);
  } else if (countryCodes.length > 1) {
    params.push(countryCodes);
    where.push(`country_code = ANY($${params.length}::text[])`);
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

  return { where, params };
}
