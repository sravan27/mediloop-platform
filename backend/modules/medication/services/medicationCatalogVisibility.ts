/**
 * Visibility rules — medication_catalog vs public e-commerce.
 *
 * Patients must never see prescription-required, secured, or controlled
 * medicines on the public marketplace.
 */

export interface MedicationCatalogRegulatoryFlags {
  prescriptionRequired: boolean;
  requiresSecureFlow: boolean;
  isControlled: boolean;
}

export function isSecuredPrescriptionCatalogRow(
  flags: MedicationCatalogRegulatoryFlags,
): boolean {
  return flags.requiresSecureFlow || flags.isControlled;
}

/** Rows that must not appear on public patient e-commerce surfaces. */
export function isExcludedFromPublicEcommerce(
  flags: MedicationCatalogRegulatoryFlags,
): boolean {
  return flags.prescriptionRequired ||
    flags.requiresSecureFlow ||
    flags.isControlled;
}
