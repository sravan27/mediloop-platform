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
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";

export type PharmacyMedicationCatalogSearchParams = {
  search?: string;
  sourceSystem?: MedicationSourceSystem;
  prescriptionRequired?: boolean;
  securedPrescriptionRequired?: boolean;
  controlledSubstanceFlag?: boolean;
  country?: string;
  dosageForm?: string;
  atcCode?: string;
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

  async search(
    actor: PrescriptionActor,
    filters: PharmacyMedicationCatalogSearchParams,
  ): Promise<PharmacyMedicationCatalogSearchResult> {
    requirePharmacyCapability(actor, "pharmacy.medication_catalog.read");

    const repoFilters: MedicationCatalogSearchFilters = {
      search: filters.search,
      sourceSystem: filters.sourceSystem,
      prescriptionRequired: filters.prescriptionRequired,
      securedPrescriptionRequired: filters.securedPrescriptionRequired,
      controlledSubstanceFlag: filters.controlledSubstanceFlag,
      countryCode: filters.country,
      dosageForm: filters.dosageForm,
      atcCode: filters.atcCode,
      sortBy: filters.sortBy ?? "name",
      sortDir: filters.sortDir ?? "asc",
      limit: filters.limit,
      offset: filters.offset,
      activeOnly: true,
    };

    return await this.repo.search(repoFilters);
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
