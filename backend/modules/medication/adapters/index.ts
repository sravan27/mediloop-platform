export type {
  MedicationDataSourceAdapter,
  MedicationDataSourceParseResult,
} from "./medicationDataSourceAdapter.ts";
export { BdpmMedicationAdapter, bdpmMedicationAdapter } from "./bdpmMedicationAdapter.ts";
export { EmaMedicationAdapter, emaMedicationAdapter } from "./emaMedicationAdapter.ts";
export {
  LuxembourgMedicationReferenceAdapter,
  luxembourgMedicationReferenceAdapter,
} from "./luxembourgMedicationReferenceAdapter.ts";
export {
  DisabledVidalMedicationEnrichmentAdapter,
  vidalMedicationEnrichmentAdapter,
} from "./vidalMedicationEnrichmentAdapter.ts";

import type { MedicationDataSourceAdapter } from "./medicationDataSourceAdapter.ts";
import { bdpmMedicationAdapter } from "./bdpmMedicationAdapter.ts";
import { emaMedicationAdapter } from "./emaMedicationAdapter.ts";
import { luxembourgMedicationReferenceAdapter } from "./luxembourgMedicationReferenceAdapter.ts";

export const medicationDataSourceAdapters: MedicationDataSourceAdapter[] = [
  bdpmMedicationAdapter,
  emaMedicationAdapter,
  luxembourgMedicationReferenceAdapter,
];
