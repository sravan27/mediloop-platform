/**
 * Pharmacy medication databank lookup — authenticated pharmacy workspace only.
 */

import { requirePharmacyCapability } from "../../prescriptions/authorization/pharmacyAuthorization.ts";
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
import type { MedicationCatalogFacets } from "../types/medicationCatalogSegment.ts";
import type { MedicationCatalogSegment } from "../types/medicationCatalogSegment.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";

export type PharmacyMedicationCatalogFilterParams = {
  search?: string;
  sourceSystem?: MedicationSourceSystem;
  catalogSegment?: MedicationCatalogSegment;
  catalogSubcategory?: MedicationCatalogSubcategory;
  prescriptionRequired?: boolean;
  securedPrescriptionRequired?: boolean;
  controlledSubstanceFlag?: boolean;
  country?: string;
  dosageForm?: string;
  atcCode?: string;
};

export type PharmacyMedicationCatalogSearchParams =
  PharmacyMedicationCatalogFilterParams & {
    sortBy?: MedicationCatalogSortKey;
    sortDir?: "asc" | "desc";
    limit?: number;
    offset?: number;
  };

export class PharmacyMedicationCatalogService {
  constructor(
    private readonly repo: MedicationCatalogSearchRepository =
      medicationCatalogSearchRepository,
  ) {}

  private toRepoFilters(
    filters: PharmacyMedicationCatalogFilterParams,
    extra?: Pick<
      MedicationCatalogSearchFilters,
      "sortBy" | "sortDir" | "limit" | "offset"
    >,
  ): MedicationCatalogSearchFilters {
    return {
      search: filters.search,
      sourceSystem: filters.sourceSystem,
      catalogSegment: filters.catalogSegment,
      catalogSubcategory: filters.catalogSubcategory,
      prescriptionRequired: filters.prescriptionRequired,
      securedPrescriptionRequired: filters.securedPrescriptionRequired,
      controlledSubstanceFlag: filters.controlledSubstanceFlag,
      countryCode: filters.country,
      dosageForm: filters.dosageForm,
      atcCode: filters.atcCode,
      activeOnly: true,
      ...extra,
    };
  }

  async search(
    actor: PrescriptionActor,
    filters: PharmacyMedicationCatalogSearchParams,
  ): Promise<PharmacyMedicationCatalogSearchResult> {
    requirePharmacyCapability(actor, "pharmacy.medication_catalog.read");

    return await this.repo.search(
      this.toRepoFilters(filters, {
        sortBy: filters.sortBy ?? "name",
        sortDir: filters.sortDir ?? "asc",
        limit: filters.limit,
        offset: filters.offset,
      }),
    );
  }

  async getFacets(
    actor: PrescriptionActor,
    filters: PharmacyMedicationCatalogFilterParams,
  ): Promise<MedicationCatalogFacets> {
    requirePharmacyCapability(actor, "pharmacy.medication_catalog.read");
    return await this.repo.countFacets(this.toRepoFilters(filters));
  }

  async getById(
    actor: PrescriptionActor,
    medicationCatalogId: string,
  ): Promise<PharmacyMedicationCatalogItem | null> {
    requirePharmacyCapability(actor, "pharmacy.medication_catalog.read");
    return await this.repo.getById(medicationCatalogId);
  }
}

export const pharmacyMedicationCatalogService =
  new PharmacyMedicationCatalogService();
