/**
 * Core e-commerce domain enums and shared primitives.
 * Reference catalog (BDPM/EMA/CNS) is separate from stock — see docs/ecommerce/marketplace-architecture.md.
 * FHIR R4 mirrors (HAPI FHIR) — see types/fhir.ts and docs/ecommerce/marketplace-architecture.md.
 */

import type { FhirClinicalLinks, MarketplaceDisplayMode } from "./fhir";

export const PRODUCT_VISIBILITY = [
  "private_pharmacy_inventory",
  "public_marketplace",
  "b2b_supplier_catalogue",
] as const;

export type ProductVisibility = (typeof PRODUCT_VISIBILITY)[number];

export const PRODUCT_REGULATION_TYPE = [
  "prescription_required",
  "secured_prescription_required",
  "pharmacy_only",
  "otc",
  "parapharmacy",
  "wellness",
  "medical_device",
  "wearable",
  "fitness",
  "supplement",
  "cosmetic",
  "other",
] as const;

export type ProductRegulationType = (typeof PRODUCT_REGULATION_TYPE)[number];

export const COMMISSION_MODEL = [
  "marketplace_commission",
  "wholesale_resale_margin",
] as const;

export type CommissionModel = (typeof COMMISSION_MODEL)[number];

/** Who lists the product (seller side). */
export const SELLER_TYPE = [
  "pharmacy",
  "partner_provider",
  "mediloop_resale",
  "brand_partner",
  "other",
] as const;

export type SellerType = (typeof SELLER_TYPE)[number];

/** Buyer context for eligibility checks (not auth roles — derived from session + tenant). */
export interface BuyerEligibility {
  isAuthenticated: boolean;
  roles: string[];
  tenantTypes: string[];
  /** Active workspace tenant id when applicable. */
  activeTenantId?: string;
}

/** Shared product reference fields (catalog metadata, not stock quantities). */
export interface ProductReference {
  id: string;
  name: string;
  sku?: string;
  imageUrl?: string;
  regulationType: ProductRegulationType;
  visibility: ProductVisibility;
  /**
   * Normalized medication id (Mediloop Medication Service).
   * Maps clinically to FHIR Medication — not pharmacy stock or marketplace quantity.
   */
  medicationCatalogId?: string;
  /** Optional HAPI FHIR mirror links for interoperability. */
  fhir?: FhirClinicalLinks;
  /**
   * Marketplace UX mode. Prescription-tied rows must be `reference_only`
   * (browse/display only; fulfilment via MedicationRequest → dispense).
   */
  marketplaceDisplayMode?: MarketplaceDisplayMode;
}

export type { FhirClinicalLinks, FhirMedicationResource, MarketplaceDisplayMode } from "./fhir";
export { FHIR_MEDICATION_RESOURCE, MARKETPLACE_DISPLAY_MODE } from "./fhir";
