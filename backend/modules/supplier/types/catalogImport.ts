import type { B2bSupplierProductStatus } from "./b2bSupplierProduct.ts";

/** Single row in POST /api/supplier/catalog/import */
export interface CatalogImportRowInput {
  supplierSku: string;
  title: string;
  description?: string | null;
  brand?: string | null;
  category: string;
  subcategory?: string | null;
  productType: string;
  ean?: string | null;
  cip13?: string | null;
  unitPriceCents: number;
  currency?: string;
  minimumOrderQuantity?: number;
  packSize?: number;
  availableQuantity?: number | null;
  leadTimeDays?: number | null;
  images?: unknown[] | null;
  status?: string;
  medicationCatalogId?: string | null;
  regulatoryType?: string;
}

export interface CatalogImportBatchInput {
  items: CatalogImportRowInput[];
}

export interface CatalogImportRowError {
  index: number;
  supplierSku: string | null;
  code: string;
  message: string;
}

export interface CatalogImportStats {
  inserted: number;
  updated: number;
  skipped: number;
  rejected: number;
  errors: CatalogImportRowError[];
}

export interface CatalogImportNormalizedRow {
  supplierSku: string;
  displayName: string;
  description: string | null;
  brand: string | null;
  category: string;
  subcategory: string | null;
  productType: string;
  ean: string | null;
  cip13: string | null;
  unitPrice: string;
  currency: string;
  minimumOrderQuantity: number;
  packSize: number;
  availableQuantity: number | null;
  leadTimeDays: number | null;
  imagesJson: unknown[] | null;
  status: B2bSupplierProductStatus;
  medicationCatalogId: string | null;
  regulatoryType: string;
  contentFingerprint: string;
}
