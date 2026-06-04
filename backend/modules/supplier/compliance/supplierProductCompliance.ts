/**
 * B2B supplier catalogue compliance — Track A P4.
 */

import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  B2B_SUPPLIER_PRODUCT_VISIBILITY,
  type B2bProductAvailabilityStatus,
  B2B_PRODUCT_AVAILABILITY_STATUSES,
  type B2bSupplierProductStatus,
  B2B_PRODUCT_STATUSES,
  type ProductRegulationType,
  PRODUCT_REGULATION_TYPES,
} from "../types/b2bSupplierProduct.ts";

const PRESCRIPTION_REGULATION = new Set<ProductRegulationType>([
  "prescription_required",
  "secured_prescription_required",
]);

export function requiresPrescriptionFlow(
  regulatoryType: ProductRegulationType,
): boolean {
  return PRESCRIPTION_REGULATION.has(regulatoryType);
}

export function parseRegulationType(raw: string): ProductRegulationType {
  const value = raw.trim() as ProductRegulationType;
  if (!PRODUCT_REGULATION_TYPES.includes(value)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_regulatory_type",
      `Invalid regulatory_type: ${raw}`,
    );
  }
  return value;
}

export function parseProductStatus(raw: string): B2bSupplierProductStatus {
  const value = raw.trim() as B2bSupplierProductStatus;
  if (!B2B_PRODUCT_STATUSES.includes(value)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_product_status",
      `Invalid status: ${raw}`,
    );
  }
  return value;
}

export function parseAvailabilityStatus(
  raw: string,
): B2bProductAvailabilityStatus {
  const value = raw.trim() as B2bProductAvailabilityStatus;
  if (!B2B_PRODUCT_AVAILABILITY_STATUSES.includes(value)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_availability_status",
      `Invalid availability_status: ${raw}`,
    );
  }
  return value;
}

/** B2B catalogue rows must never be public marketplace listings. */
export function assertB2bCatalogueVisibility(
  visibility: string | undefined,
): void {
  if (visibility != null && visibility !== B2B_SUPPLIER_PRODUCT_VISIBILITY) {
    throw PrescriptionServiceError.badRequest(
      "invalid_product_visibility",
      "Supplier catalogue products must use visibility b2b_supplier_catalogue only.",
      { visibility },
    );
  }
}

/** Rx/secured products cannot be published to public marketplace (defence in depth). */
export function assertNotPublicMarketplacePublishable(input: {
  regulatoryType: ProductRegulationType;
  visibility?: string;
  marketplaceVisible?: boolean;
}): void {
  assertB2bCatalogueVisibility(input.visibility);
  if (input.marketplaceVisible === true) {
    throw PrescriptionServiceError.badRequest(
      "marketplace_publish_forbidden",
      "B2B catalogue products cannot be marked public marketplace-visible.",
    );
  }
  if (
    requiresPrescriptionFlow(input.regulatoryType) &&
    input.visibility === "public_marketplace"
  ) {
    throw PrescriptionServiceError.badRequest(
      "rx_public_listing_forbidden",
      "Prescription-class products cannot be public marketplace listings.",
    );
  }
}

export function toSanitizedProduct(
  row: import("../types/b2bSupplierProduct.ts").B2bSupplierProduct & {
    availableQuantity?: string | number | null;
  },
): import("../types/b2bSupplierProduct.ts").SanitizedB2bSupplierProduct {
  let availableQuantity: number | null = null;
  if (row.availableQuantity != null && row.availableQuantity !== "") {
    const n = Number(row.availableQuantity);
    if (Number.isFinite(n) && n >= 0) availableQuantity = n;
  }
  return {
    productId: row.id,
    supplierSku: row.supplierSku,
    displayName: row.displayName,
    description: row.description,
    unitPrice: row.unitPrice,
    currency: row.currency,
    minimumOrderQuantity: row.minimumOrderQuantity,
    packSize: row.packSize,
    availableQuantity,
    availabilityStatus: row.availabilityStatus,
    regulatoryType: row.regulatoryType,
    status: row.status,
    medicationCatalogId: row.medicationCatalogId,
    visibility: row.visibility,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
