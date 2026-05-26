/**
 * Pharmacy-facing medication catalog DTOs (no import internals).
 */

import type { CountryCode, MedicationCodeSystem } from "../../prescriptions/types/statuses.ts";
import type { MedicationSourceSystem } from "./normalizedMedication.ts";

export interface PharmacyMedicationCatalogItem {
  /** Internal id for pharmacy stock linking only — never expose on public APIs. */
  medicationCatalogId: string;
  code: string;
  codeSystem: MedicationCodeSystem;
  sourceSystem: MedicationSourceSystem | null;
  normalizedDisplayName: string;
  brandName: string | null;
  genericName: string | null;
  activeSubstance: string | null;
  strength: string | null;
  dosageForm: string | null;
  routeOfAdministration: string | null;
  packageUnitCount: number | null;
  packageUnitType: string | null;
  atcCode: string | null;
  prescriptionRequired: boolean;
  /** True when secured signing workflow applies (`requires_secure_flow` or controlled). */
  securedPrescriptionRequired: boolean;
  controlledSubstanceFlag: boolean;
  isOtc: boolean;
  isParapharmacy: boolean;
  isMarketplaceEligible: boolean;
  marketplaceBlockReason: string | null;
  marketingAuthorizationStatus: string | null;
  country: CountryCode | null;
  language: string | null;
  /** Short posology / administration hint for prescribers (not full RCP). */
  prescribingHint: string | null;
}

export interface PharmacyMedicationCatalogSearchResult {
  items: PharmacyMedicationCatalogItem[];
  total: number;
}
