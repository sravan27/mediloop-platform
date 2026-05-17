/**
 * Supplier B2B catalogue API — Track A P4.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type SupplierProductStatus =
  | "draft"
  | "active"
  | "suspended"
  | "discontinued";

export type SupplierProductAvailability =
  | "available"
  | "limited"
  | "out_of_stock"
  | "discontinued";

export type ProductRegulationType =
  | "prescription_required"
  | "secured_prescription_required"
  | "pharmacy_only"
  | "otc"
  | "parapharmacy"
  | "wellness"
  | "medical_device"
  | "wearable"
  | "fitness"
  | "supplement"
  | "cosmetic"
  | "other";

export interface ApiSanitizedSupplierProduct {
  productId: string;
  supplierSku: string;
  displayName: string;
  description: string | null;
  unitPrice: string;
  currency: string;
  minimumOrderQuantity: number;
  packSize: number;
  availabilityStatus: SupplierProductAvailability;
  regulatoryType: ProductRegulationType;
  status: SupplierProductStatus;
  medicationCatalogId: string | null;
  visibility: "b2b_supplier_catalogue";
  createdAt: string;
  updatedAt: string;
}

export interface SupplierProductWriteBody {
  supplierSku: string;
  displayName: string;
  description?: string | null;
  unitPrice: number | string;
  currency?: string;
  minimumOrderQuantity?: number;
  packSize?: number;
  availabilityStatus?: SupplierProductAvailability;
  regulatoryType: ProductRegulationType;
  status?: SupplierProductStatus;
  medicationCatalogId?: string | null;
}

async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, {
    ...init,
    headers: buildAuthHeaders(
      init?.method && init.method !== "GET"
        ? {
            "Content-Type": "application/json",
            ...(init.headers as Record<string, string>),
          }
        : (init?.headers as Record<string, string>),
    ),
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    throw new PrescriptionsApiError(
      res.status,
      (data.code as string | undefined) ?? "request_failed",
      data.error ?? res.statusText ?? "Request failed.",
    );
  }
  return data as T;
}

export async function listSupplierProducts(params: {
  status?: SupplierProductStatus;
  availabilityStatus?: SupplierProductAvailability;
  limit?: number;
  offset?: number;
} = {}): Promise<{ items: ApiSanitizedSupplierProduct[] }> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/supplier/products`);
  if (params.status) url.searchParams.set("status", params.status);
  if (params.availabilityStatus) {
    url.searchParams.set("availabilityStatus", params.availabilityStatus);
  }
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.offset != null) {
    url.searchParams.set("offset", String(params.offset));
  }
  return await fetchJson(url.toString(), { method: "GET" });
}

export async function getSupplierProduct(
  productId: string,
): Promise<ApiSanitizedSupplierProduct> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/supplier/products/${encodeURIComponent(productId)}`,
    { method: "GET" },
  );
}

export async function createSupplierProduct(
  body: SupplierProductWriteBody,
): Promise<ApiSanitizedSupplierProduct> {
  return await fetchJson(`${MEDILOOP_API_BASE}/api/supplier/products`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function updateSupplierProduct(
  productId: string,
  body: Partial<SupplierProductWriteBody>,
): Promise<ApiSanitizedSupplierProduct> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/supplier/products/${encodeURIComponent(productId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}
