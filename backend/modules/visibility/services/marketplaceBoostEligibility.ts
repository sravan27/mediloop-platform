/**
 * Guards for marketplace product visibility boosts — public-safe listings only.
 */

export interface MarketplaceBoostProductFacts {
  prescriptionRequired?: boolean;
  securedPrescriptionRequired?: boolean;
  controlledSubstanceFlag?: boolean;
  complianceStatus?: string | null;
  listingStatus?: string | null;
  visibility?: string | null;
  rejectedAt?: string | null;
}

export function isMarketplaceProductBoostEligible(
  facts: MarketplaceBoostProductFacts,
): boolean {
  if (facts.prescriptionRequired) return false;
  if (facts.securedPrescriptionRequired) return false;
  if (facts.controlledSubstanceFlag) return false;
  if ((facts.complianceStatus ?? "").toLowerCase() !== "eligible") return false;
  const status = (facts.listingStatus ?? "").toLowerCase();
  if (status && status !== "published" && status !== "active") return false;
  if (facts.rejectedAt) return false;
  if (facts.visibility && facts.visibility.toLowerCase() === "private") return false;
  return true;
}
