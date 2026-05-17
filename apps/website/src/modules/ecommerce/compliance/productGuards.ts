import type {
  BuyerEligibility,
  MarketplaceDisplayMode,
  ProductRegulationType,
  ProductVisibility,
} from "../types/domain";

const PRESCRIPTION_REGULATION: ProductRegulationType[] = [
  "prescription_required",
  "secured_prescription_required",
];

const PHARMACY_STAFF_ROLES = new Set([
  "pharmacist",
  "pharmacy_owner",
  "pharmacy_staff",
  "admin",
]);

const B2B_BUYER_ROLES = new Set([
  "pharmacist",
  "pharmacy_owner",
  "pharmacy_staff",
]);

const PHARMACY_TENANT_TYPES = new Set(["pharmacy"]);

type ProductGuardInput = {
  visibility: ProductVisibility;
  regulationType: ProductRegulationType;
  marketplaceDisplayMode?: MarketplaceDisplayMode;
};

/**
 * Prescription medicines must follow the clinical workflow mirrored as
 * FHIR MedicationRequest → pharmacy preparation → MedicationDispense (after payment),
 * not marketplace cart checkout.
 */
export function requiresPrescriptionFlow(
  regulationType: ProductRegulationType,
): boolean {
  return PRESCRIPTION_REGULATION.includes(regulationType);
}

/**
 * Reference/display-only on the public marketplace (e.g. FHIR Medication-linked info).
 * Never eligible for add-to-cart; fulfilment stays on MedicationRequest path.
 */
export function isClinicalReferenceOnly(product: ProductGuardInput): boolean {
  if (product.marketplaceDisplayMode === "reference_only") return true;
  return requiresPrescriptionFlow(product.regulationType);
}

export function isPharmacyPrivateInventory(
  visibility: ProductVisibility,
): boolean {
  return visibility === "private_pharmacy_inventory";
}

export function isB2BOnly(visibility: ProductVisibility): boolean {
  return visibility === "b2b_supplier_catalogue";
}

export function isPublicMarketplace(visibility: ProductVisibility): boolean {
  return visibility === "public_marketplace";
}

/**
 * Whether a product may appear on public marketplace browse/search.
 * Prescription-tied rows may appear only as `reference_only` (not purchasable listings).
 */
export function canProductBePubliclyListed(product: ProductGuardInput): boolean {
  if (!isPublicMarketplace(product.visibility)) return false;

  if (requiresPrescriptionFlow(product.regulationType)) {
    return product.marketplaceDisplayMode === "reference_only";
  }

  if (product.regulationType === "pharmacy_only") return false;
  return true;
}

/**
 * Whether "Add to cart" is allowed.
 *
 * - Blocks `reference_only` and all prescription regulation types.
 * - FHIR Medication catalog links do not imply purchasability.
 * - Operational stock/checkout tables remain separate from FHIR resources.
 */
export function canProductBeAddedToCart(
  product: ProductGuardInput,
  buyer: BuyerEligibility,
): boolean {
  if (isClinicalReferenceOnly(product)) return false;

  if (isPharmacyPrivateInventory(product.visibility)) return false;

  if (requiresPrescriptionFlow(product.regulationType)) return false;

  if (isB2BOnly(product.visibility)) {
    return buyerIsApprovedB2BBuyer(buyer);
  }

  if (product.regulationType === "pharmacy_only") return false;

  if (!isPublicMarketplace(product.visibility)) return false;

  return canProductBePubliclyListed(product);
}

export function buyerHasPharmacyContext(buyer: BuyerEligibility): boolean {
  if (!buyer.isAuthenticated) return false;
  const roleMatch = buyer.roles.some((r) => PHARMACY_STAFF_ROLES.has(r.toLowerCase()));
  const tenantMatch = buyer.tenantTypes.some((t) =>
    PHARMACY_TENANT_TYPES.has(t.toLowerCase())
  );
  return roleMatch && tenantMatch;
}

export function buyerIsApprovedB2BBuyer(buyer: BuyerEligibility): boolean {
  if (!buyer.isAuthenticated) return false;
  return buyer.roles.some((r) => B2B_BUYER_ROLES.has(r.toLowerCase())) &&
    buyer.tenantTypes.some((t) => PHARMACY_TENANT_TYPES.has(t.toLowerCase()));
}
