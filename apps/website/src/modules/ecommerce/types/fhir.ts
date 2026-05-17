/**
 * FHIR R4 alignment (HAPI FHIR) for medication-related concepts.
 *
 * FHIR is the interoperability / clinical mapping layer. It does NOT replace
 * operational tables (pharmacy stock, marketplace products, B2B catalogue, cart,
 * pricing, commissions, packaging, delivery).
 *
 * @see docs/ecommerce/marketplace-architecture.md
 */

/** Core medication-related FHIR R4 resource types used by Mediloop. */
export const FHIR_MEDICATION_RESOURCE = [
  "Medication",
  "MedicationRequest",
  "MedicationDispense",
  "MedicationStatement",
  "AllergyIntolerance",
] as const;

export type FhirMedicationResource = (typeof FHIR_MEDICATION_RESOURCE)[number];

/**
 * Operational → FHIR mapping (clinical mirror links, not stock).
 *
 * | Mediloop domain                         | FHIR R4              |
 * |----------------------------------------|----------------------|
 * | Internal normalized medication catalog | Medication           |
 * | Prescription item / prescribed med     | MedicationRequest    |
 * | Pharmacy fulfilment / paid dispense      | MedicationDispense   |
 * | Patient-reported med / adherence taken   | MedicationStatement  |
 * | Patient allergies / contraindications    | AllergyIntolerance   |
 */
export interface FhirClinicalLinks {
  /** FHIR Medication id or canonical reference (catalog mirror). */
  medicationId?: string;
  /** Set on prescription workflow rows — not marketplace SKU checkout. */
  medicationRequestId?: string;
  /** Set when pharmacy fulfils / dispenses after payment. */
  medicationDispenseId?: string;
  /** Future: patient-reported current med / dose taken history. */
  medicationStatementId?: string;
  /** Consider before interaction, dosage, or AI checks. */
  allergyIntoleranceIds?: string[];
}

/**
 * Public marketplace presentation for catalog rows tied to FHIR Medication.
 * Prescription medicines must use `reference_only` (display, never add-to-cart).
 */
export const MARKETPLACE_DISPLAY_MODE = [
  "purchasable",
  "reference_only",
] as const;

export type MarketplaceDisplayMode = (typeof MARKETPLACE_DISPLAY_MODE)[number];
