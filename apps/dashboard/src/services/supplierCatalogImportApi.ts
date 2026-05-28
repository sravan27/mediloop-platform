/**
 * Supplier B2B catalogue batch import API.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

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

export interface CatalogImportStats {
  inserted: number;
  updated: number;
  skipped: number;
  rejected: number;
  errors: Array<{
    index: number;
    supplierSku: string | null;
    code: string;
    message: string;
  }>;
}

async function fetchJson<T>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(await buildAuthHeaders()),
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new PrescriptionsApiError(
      (body as { error?: string }).error ?? res.statusText,
      res.status,
      (body as { code?: string }).code,
    );
  }
  return body as T;
}

export async function importSupplierCatalog(
  items: CatalogImportRowInput[],
): Promise<CatalogImportStats> {
  return await fetchJson(`${MEDILOOP_API_BASE}/api/supplier/catalog/import`, {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}
