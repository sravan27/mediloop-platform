/**
 * Pharmacy marketplace compliance — sellable OTC/parapharmacy only.
 *
 * Marketplace listings are a publication layer on stock linked to
 * medication_catalog (master professional catalog), not a separate product
 * universe. See docs/architecture/pharmacy-catalog-marketplace-architecture.md.
 *
 * Rx / secured / controlled catalog rows remain pharmacist-only; they must
 * never appear in marketplace management or public listing APIs.
 */

import { PrescriptionServiceError } from "../services/errors.ts";
import {
  type ProductRegulationType,
  PRODUCT_REGULATION_TYPES,
} from "../../supplier/types/b2bSupplierProduct.ts";
import { requiresPrescriptionFlow } from "../../supplier/compliance/supplierProductCompliance.ts";

/** Public sellable regulation types (aligns with website ecommerce). */
export const MARKETPLACE_ELIGIBLE_REGULATION_TYPES = [
  "otc",
  "parapharmacy",
  "wellness",
  "medical_device",
  "wearable",
  "cosmetic",
  "fitness",
  "supplement",
  "other",
] as const;

export type MarketplaceEligibleRegulationType =
  (typeof MARKETPLACE_ELIGIBLE_REGULATION_TYPES)[number];

const ELIGIBLE_SET = new Set<string>(MARKETPLACE_ELIGIBLE_REGULATION_TYPES);

export interface StockCatalogComplianceFlags {
  prescriptionRequired: boolean;
  securedPrescriptionRequired: boolean;
  controlledSubstanceFlag: boolean;
  availabilityStatus: string;
  /** When stock is linked to medication_catalog, prefer stored profile. */
  catalogMarketplaceEligible?: boolean | null;
  catalogMarketplaceBlockReason?: string | null;
}

/**
 * Whether a stock row may appear in the pharmacist marketplace management UI.
 * Does not consult listing table — catalog + stock status only.
 */
export function isStockEligibleForPharmacyMarketplace(
  flags: StockCatalogComplianceFlags,
): boolean {
  if (flags.availabilityStatus === "controlled_stock_requires_validation") {
    return false;
  }
  if (flags.availabilityStatus === "not_stocked_anymore") {
    return false;
  }
  if (flags.catalogMarketplaceBlockReason) {
    return false;
  }
  if (flags.catalogMarketplaceEligible === false) {
    return false;
  }
  if (flags.catalogMarketplaceEligible === true) {
    return true;
  }
  if (
    flags.prescriptionRequired ||
    flags.securedPrescriptionRequired ||
    flags.controlledSubstanceFlag
  ) {
    return false;
  }
  return true;
}

export function parseMarketplaceRegulationType(
  raw: string,
): ProductRegulationType {
  const value = raw.trim() as ProductRegulationType;
  if (!PRODUCT_REGULATION_TYPES.includes(value)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_regulatory_type",
      `Invalid regulatory_type: ${raw}`,
    );
  }
  return value;
}

export function assertMarketplaceRegulationTypeAllowed(
  regulatoryType: ProductRegulationType,
): void {
  if (requiresPrescriptionFlow(regulatoryType)) {
    throw PrescriptionServiceError.badRequest(
      "rx_marketplace_listing_forbidden",
      "Prescription-class products cannot have public marketplace listings.",
      { regulatoryType },
    );
  }
  if (regulatoryType === "pharmacy_only") {
    throw PrescriptionServiceError.badRequest(
      "pharmacy_only_marketplace_forbidden",
      "Pharmacy-only products cannot be public marketplace listings.",
      { regulatoryType },
    );
  }
  if (!ELIGIBLE_SET.has(regulatoryType)) {
    throw PrescriptionServiceError.badRequest(
      "regulation_type_not_marketplace_eligible",
      `Regulatory type '${regulatoryType}' is not eligible for the public marketplace.`,
      { regulatoryType },
    );
  }
}

/** Default when pharmacist creates a listing from eligible stock without explicit type. */
export function defaultMarketplaceRegulationType(): MarketplaceEligibleRegulationType {
  return "parapharmacy";
}
