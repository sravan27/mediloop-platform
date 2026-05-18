/**
 * Pharmacy-facing B2B catalogue discovery — Track A P5.
 * No PHI, marketplace, or patient checkout fields.
 */

import type {
  B2bProductAvailabilityStatus,
  B2bSupplierProductVisibility,
  ProductRegulationType,
} from "./b2bSupplierProduct.ts";

export interface PharmacyB2bCatalogProduct {
  productId: string;
  supplierTenantId: string;
  supplierLegalName: string;
  supplierTradingName: string | null;
  supplierSku: string;
  displayName: string;
  unitPrice: string;
  currency: string;
  packSize: number;
  minimumOrderQuantity: number;
  availabilityStatus: B2bProductAvailabilityStatus;
  regulatoryType: ProductRegulationType;
  visibility: B2bSupplierProductVisibility;
  medicationCatalogId: string | null;
}

export interface PharmacyB2bCatalogProductLink {
  productId: string;
  supplierTenantId: string;
  supplierLegalName: string;
  supplierTradingName: string | null;
  supplierSku: string;
  displayName: string;
  unitPrice: string;
  currency: string;
  packSize: number;
  regulatoryType: ProductRegulationType;
}

export const PHARMACY_CATALOG_FORBIDDEN_RESPONSE_KEYS = [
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
  "marketplaceVisible",
  "marketplace_visible",
  "publicMarketplace",
  "description",
] as const;
