import type {
  CommissionModel,
  ProductReference,
  ProductRegulationType,
  ProductVisibility,
  SellerType,
} from "./domain";

/**
 * Public marketplace listing (OTC, parapharmacy, wellness, devices, partner goods).
 * May link `fhir.medicationId` for catalog enrichment; Rx listings use `reference_only`.
 */
export interface MarketplaceProduct extends ProductReference {
  visibility: "public_marketplace";
  description?: string;
  priceCents: number;
  currency: string;
  sellerId: string;
  sellerType: SellerType;
  commissionModel: CommissionModel;
  /** Commission rate (8–15%) or resale margin band (15–30%) depending on model. */
  commercialRatePercent?: number;
  category?: string;
  inStock: boolean;
}

/**
 * Pharmacy private inventory line — tied to pharmacy_stock_items / prescription prep.
 * Never directly purchasable on the public marketplace.
 */
export interface PharmacyPrivateInventoryProduct extends ProductReference {
  visibility: "private_pharmacy_inventory";
  pharmacyTenantId: string;
  quantityOnHand: number;
  reorderThreshold?: number;
  /** Links to prescription workflow, not marketplace checkout. */
  prescriptionWorkflowOnly: true;
}

/** B2B supplier catalogue line — pharmacy buyers order from approved providers. */
export interface B2BSupplierProduct extends ProductReference {
  visibility: "b2b_supplier_catalogue";
  supplierTenantId: string;
  unitPriceCents: number;
  currency: string;
  minimumOrderQuantity?: number;
  packSize?: number;
  /** Approved pharmacy tenant ids allowed to purchase. */
  approvedBuyerTenantIds: string[];
}

export type CatalogProduct =
  | MarketplaceProduct
  | PharmacyPrivateInventoryProduct
  | B2BSupplierProduct;
