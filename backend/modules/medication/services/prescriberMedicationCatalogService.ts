/**
 * Prescriber medication databank lookup — same platform catalog as pharmacy,
 * without requiring a pharmacy workspace membership.
 */

import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../prescriptions/services/prescriptionService.ts";
import {
  MedicationCatalogSearchRepository,
  medicationCatalogSearchRepository,
  type MedicationCatalogSearchFilters,
  type MedicationCatalogSortKey,
} from "../repositories/medicationCatalogSearchRepository.ts";
import type {
  PharmacyMedicationCatalogItem,
  PharmacyMedicationCatalogSearchResult,
} from "../types/pharmacyMedicationCatalog.ts";
import type { MedicationCatalogSubcategory } from "../catalog/medicationCatalogCategoryTree.ts";
import type { MedicationCatalogSegment } from "../types/medicationCatalogSegment.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";
import { catalogSearchCountryCodesForPrescribing } from "./catalogSearchCountryCodes.ts";

export const PRESCRIBER_MEDICATION_CATALOG_ROLES = new Set([
  "doctor",
  "veterinarian",
  "dentist",
  "midwife",
  "cabinet_owner",
  "doctor_owner",
  "superadmin",
]);

export type PrescriberMedicationCatalogFilterParams = {
  search?: string;
  sourceSystem?: MedicationSourceSystem;
  catalogSegment?: MedicationCatalogSegment;
  catalogSubcategory?: MedicationCatalogSubcategory;
  country?: string;
  dosageForm?: string;
  atcCode?: string;
};

export type PrescriberMedicationCatalogSearchParams =
  PrescriberMedicationCatalogFilterParams & {
    sortBy?: MedicationCatalogSortKey;
    sortDir?: "asc" | "desc";
    limit?: number;
    offset?: number;
  };

function requirePrescriberCatalogActor(actor: PrescriptionActor): void {
  if (!actor.userId) {
    throw PrescriptionServiceError.unauthorized(
      "authentication_required",
      "Authentication required.",
    );
  }
  if (!PRESCRIBER_MEDICATION_CATALOG_ROLES.has(actor.role.toLowerCase())) {
    throw PrescriptionServiceError.forbidden(
      "role_cannot_read_medication_catalog",
      "Only prescribers can search the medication databank.",
    );
  }
}

export class PrescriberMedicationCatalogService {
  constructor(
    private readonly repo: MedicationCatalogSearchRepository =
      medicationCatalogSearchRepository,
  ) {}

  private toRepoFilters(
    filters: PrescriberMedicationCatalogFilterParams,
    extra?: Pick<
      MedicationCatalogSearchFilters,
      "sortBy" | "sortDir" | "limit" | "offset"
    >,
  ): MedicationCatalogSearchFilters {
    return {
      search: filters.search,
      sourceSystem: filters.sourceSystem,
      catalogSegment: filters.catalogSegment,
      countryCodes: catalogSearchCountryCodesForPrescribing(filters.country),
      dosageForm: filters.dosageForm,
      atcCode: filters.atcCode,
      activeOnly: true,
      ...extra,
    };
  }

  async search(
    actor: PrescriptionActor,
    filters: PrescriberMedicationCatalogSearchParams,
  ): Promise<PharmacyMedicationCatalogSearchResult> {
    requirePrescriberCatalogActor(actor);
    return await this.repo.search(
      this.toRepoFilters(filters, {
        sortBy: filters.sortBy ?? "name",
        sortDir: filters.sortDir ?? "asc",
        limit: Math.min(filters.limit ?? 25, 50),
        offset: filters.offset ?? 0,
      }),
    );
  }

  async getById(
    actor: PrescriptionActor,
    medicationCatalogId: string,
  ): Promise<PharmacyMedicationCatalogItem | null> {
    requirePrescriberCatalogActor(actor);
    return await this.repo.getById(medicationCatalogId);
  }
}

export const prescriberMedicationCatalogService =
  new PrescriberMedicationCatalogService();
