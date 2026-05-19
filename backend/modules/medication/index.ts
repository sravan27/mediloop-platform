export type {
  MedicationImportReport,
  MedicationSourceSystem,
  NormalizedMedicationRecord,
} from "./types/normalizedMedication.ts";

export {
  medicationDataSourceAdapters,
  bdpmMedicationAdapter,
  emaMedicationAdapter,
  luxembourgMedicationReferenceAdapter,
  vidalMedicationEnrichmentAdapter,
} from "./adapters/index.ts";

export { medicationImportService, MedicationImportService } from "./services/medicationImportService.ts";
export {
  medicationImportBatchDeactivationService,
  MedicationImportBatchDeactivationService,
  formatMedicationBatchDeactivationReport,
} from "./services/medicationImportBatchDeactivationService.ts";
export {
  pharmacyMedicationCatalogService,
  PharmacyMedicationCatalogService,
} from "./services/pharmacyMedicationCatalogService.ts";
export {
  isExcludedFromPublicEcommerce,
  isSecuredPrescriptionCatalogRow,
} from "./services/medicationCatalogVisibility.ts";
export {
  normalizeMedicationName,
  normalizeStrength,
  normalizeDosageForm,
  buildNormalizedDisplayName,
} from "./services/medicationNormalization.ts";
export {
  matchMedicationReference,
  findGenericAlternatives,
  resolvePackageSizeForRefillCalculation,
} from "./services/medicationMatching.ts";
export {
  evaluatePublicMarketplaceSale,
  requiresSecuredPrescriptionWorkflow,
  reimbursementIsInformational,
  aiMedicationReferenceDisclaimer,
} from "./services/medicationComplianceGuards.ts";
export { toFhirMedication } from "./fhir/medication.mapper.ts";
export {
  createFhirMedicationMirrorHandler,
  type FhirMedicationMirrorHandlerOptions,
} from "./eventHandlers/fhirMedicationMirrorHandler.ts";
export {
  isMedicationFhirMirrorEnabled,
  isMedicationFhirMirrorActive,
} from "./fhir/fhirMedicationMirrorConfig.ts";
