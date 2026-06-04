/**
 * B2B supplier catalogue types — Track A P4.
 */

export const B2B_SUPPLIER_PRODUCT_VISIBILITY = "b2b_supplier_catalogue" as const;

export type B2bSupplierProductVisibility = typeof B2B_SUPPLIER_PRODUCT_VISIBILITY;

export const B2B_PRODUCT_STATUSES = [
  "draft",
  "active",
  "suspended",
  "discontinued",
] as const;

export type B2bSupplierProductStatus = (typeof B2B_PRODUCT_STATUSES)[number];

export const B2B_PRODUCT_AVAILABILITY_STATUSES = [
  "available",
  "limited",
  "out_of_stock",
  "discontinued",
] as const;

export type B2bProductAvailabilityStatus =
  (typeof B2B_PRODUCT_AVAILABILITY_STATUSES)[number];

/** Aligns with apps/website ecommerce ProductRegulationType. */
export const PRODUCT_REGULATION_TYPES = [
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

export type ProductRegulationType = (typeof PRODUCT_REGULATION_TYPES)[number];

export interface B2bSupplierProduct {
  id: string;
  supplierTenantId: string;
  medicationCatalogId: string | null;
  supplierSku: string;
  displayName: string;
  description: string | null;
  unitPrice: string;
  currency: string;
  minimumOrderQuantity: number;
  packSize: number;
  availabilityStatus: B2bProductAvailabilityStatus;
  regulatoryType: ProductRegulationType;
  visibility: B2bSupplierProductVisibility;
  status: B2bSupplierProductStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SanitizedB2bSupplierProduct {
  productId: string;
  supplierSku: string;
  displayName: string;
  description: string | null;
  unitPrice: string;
  currency: string;
  minimumOrderQuantity: number;
  packSize: number;
  /** Known stock count; null when supplier has not declared quantity. */
  availableQuantity: number | null;
  availabilityStatus: B2bProductAvailabilityStatus;
  regulatoryType: ProductRegulationType;
  status: B2bSupplierProductStatus;
  medicationCatalogId: string | null;
  visibility: B2bSupplierProductVisibility;
  createdAt: string;
  updatedAt: string;
}

export const SUPPLIER_PRODUCT_FORBIDDEN_RESPONSE_KEYS = [
  "patientId",
  "patient_id",
  "prescriptionId",
  "prescription_id",
  "diagnosis",
  "adherence",
  "prescriptionQr",
  "prescription_qr",
  "deliveryQr",
  "delivery_qr",
  "paymentSession",
  "payment_session",
  "supplierTenantId",
  "supplier_tenant_id",
  "marketplaceVisible",
  "marketplace_visible",
  "publicMarketplace",
] as const;
