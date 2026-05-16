import type { BuyerEligibility, ProductRegulationType, ProductVisibility } from "../types/domain";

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

export function requiresPrescriptionFlow(
  regulationType: ProductRegulationType,
): boolean {
  return PRESCRIPTION_REGULATION.includes(regulationType);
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
 * Whether a product may appear on the public marketplace browse/search surfaces.
 */
export function canProductBePubliclyListed(product: {
  visibility: ProductVisibility;
  regulationType: ProductRegulationType;
}): boolean {
  if (!isPublicMarketplace(product.visibility)) return false;
  if (requiresPrescriptionFlow(product.regulationType)) return false;
  if (product.regulationType === "pharmacy_only") return false;
  return true;
}

/**
 * Whether "Add to cart" is allowed for the given buyer context.
 * Prescription medicines must use prescription → preparation → payment → delivery.
 */
export function canProductBeAddedToCart(
  product: {
    visibility: ProductVisibility;
    regulationType: ProductRegulationType;
  },
  buyer: BuyerEligibility,
): boolean {
  if (isPharmacyPrivateInventory(product.visibility)) {
    return false;
  }

  if (requiresPrescriptionFlow(product.regulationType)) {
    return false;
  }

  if (isB2BOnly(product.visibility)) {
    return buyerIsApprovedB2BBuyer(buyer);
  }

  if (product.regulationType === "pharmacy_only") {
    // Dedicated pharmacy-only channel — not patient marketplace cart (future PR).
    return false;
  }

  if (!isPublicMarketplace(product.visibility)) {
    return false;
  }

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
