/**
 * Pharmacy medication databank lookup — authenticated pharmacy workspace only.
 */

import { requirePharmacyCapability } from "../../prescriptions/authorization/pharmacyAuthorization.ts";
import type { PrescriptionActor } from "../../prescriptions/services/prescriptionService.ts";
import {
  MedicationCatalogSearchRepository,
  medicationCatalogSearchRepository,
  type MedicationCatalogSearchFilters,
} from "../repositories/medicationCatalogSearchRepository.ts";
import type { PharmacyMedicationCatalogSearchResult } from "../types/pharmacyMedicationCatalog.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";

export class PharmacyMedicationCatalogService {
  constructor(
    private readonly repo: MedicationCatalogSearchRepository =
      medicationCatalogSearchRepository,
  ) {}

  async search(
    actor: PrescriptionActor,
    filters: {
      search?: string;
      sourceSystem?: MedicationSourceSystem;
      prescriptionRequired?: boolean;
      country?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<PharmacyMedicationCatalogSearchResult> {
    requirePharmacyCapability(actor, "pharmacy.medication_catalog.read");

    const repoFilters: MedicationCatalogSearchFilters = {
      search: filters.search,
      sourceSystem: filters.sourceSystem,
      prescriptionRequired: filters.prescriptionRequired,
      countryCode: filters.country,
      limit: filters.limit,
      offset: filters.offset,
      activeOnly: true,
    };

    return await this.repo.search(repoFilters);
  }
}

export const pharmacyMedicationCatalogService =
  new PharmacyMedicationCatalogService();
