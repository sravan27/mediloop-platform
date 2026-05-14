import { InternalCatalogAdapter } from "./internalCatalogAdapter.ts";
import type { MedicationLookupAdapter } from "./medicationLookupAdapter.ts";

export type {
  MedicationLookupAdapter,
  MedicationReference,
  MedicationSearchQuery,
} from "./medicationLookupAdapter.ts";
export { InternalCatalogAdapter } from "./internalCatalogAdapter.ts";

/**
 * Default adapter used by prescription services until country-specific
 * official adapters (BDPM, CNS, EU) come online.
 *
 * Swap this binding in tests via the routes/services that import it.
 */
export const defaultMedicationAdapter: MedicationLookupAdapter =
  new InternalCatalogAdapter();
