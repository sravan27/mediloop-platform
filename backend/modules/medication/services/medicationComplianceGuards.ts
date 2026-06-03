/**
 * Medication regulatory guards — shared between catalog, marketplace, supplier B2B.
 *
 * Reimbursement data is informational only until tied to an official payer API.
 */

import { reimbursementRateIsInformationalOnly } from "../../integrations/reimbursement/reimbursementEligibilityResolver.ts";

export type CatalogRegulatoryProfile = {
  prescriptionRequired?: boolean;
  requiresSecureFlow?: boolean;
  isControlled?: boolean;
};

export type MarketplaceSaleContext = {
  visibility: "public_marketplace" | "private_pharmacy_inventory" | "b2b_supplier_catalogue";
  marketplaceDisplayMode?: "standard" | "reference_only";
};

export type MarketplaceSaleDecision =
  | { allowed: true }
  | { allowed: false; code: string; message: string };

/**
 * Public marketplace must not sell prescription-required products directly.
 * Prescription medicines may appear as reference_only listings only.
 */
export function evaluatePublicMarketplaceSale(
  profile: CatalogRegulatoryProfile,
  context: MarketplaceSaleContext,
): MarketplaceSaleDecision {
  const rxRequired = Boolean(
    profile.prescriptionRequired || profile.requiresSecureFlow,
  );

  if (context.visibility !== "public_marketplace") {
    return { allowed: true };
  }

  if (!rxRequired) {
    return { allowed: true };
  }

  if (context.marketplaceDisplayMode === "reference_only") {
    return { allowed: true };
  }

  return {
    allowed: false,
    code: "prescription_not_sold_on_marketplace",
    message:
      "Prescription-required medicines cannot be sold on the public marketplace. " +
      "Use the clinical prescription workflow (MedicationRequest → pharmacy dispense).",
  };
}

export function requiresSecuredPrescriptionWorkflow(
  profile: CatalogRegulatoryProfile,
): boolean {
  return Boolean(profile.requiresSecureFlow || profile.isControlled);
}

export function reimbursementIsInformational(): boolean {
  return reimbursementRateIsInformationalOnly();
}

export function aiMedicationReferenceDisclaimer(): string {
  return (
    "Medication catalog data is for reference and search only. " +
    "It does not constitute a diagnosis or prescribing recommendation. " +
    "Allergy and intolerance checks are required before clinical or AI suggestions."
  );
}
