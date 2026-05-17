/**
 * Inventory PR A — read-only client for GET /api/pharmacy/stock.
 *
 * Private pharmacy stock only (`pharmacy_stock_items`). No catalog /
 * marketplace endpoints.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type PharmacyStockAvailabilityStatus =
  | "in_stock"
  | "low_stock"
  | "out_of_stock"
  | "under_order"
  | "not_stocked_anymore"
  | "generic_available"
  | "requires_special_order"
  | "controlled_stock_requires_validation"
  | "unknown";

export interface ApiPharmacyStockListItem {
  id: string;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  batchNumber: string | null;
  quantityAvailable: number;
  quantityReserved: number;
  reorderThreshold: number;
  availabilityStatus: PharmacyStockAvailabilityStatus;
  isLowStock: boolean;
  hasPendingSupplierOrder: boolean;
  expectedRestockDate: string | null;
  lastMovementAt: string | null;
}

export interface ListPharmacyStockParams {
  search?: string;
  status?: PharmacyStockAvailabilityStatus;
  lowStock?: boolean;
  underOrder?: boolean;
  discontinued?: boolean;
  limit?: number;
  offset?: number;
}

export interface ListPharmacyStockResponse {
  items: ApiPharmacyStockListItem[];
}

async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, {
    ...init,
    headers: buildAuthHeaders(
      init?.headers as Record<string, string> | undefined,
    ),
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const code = (data.code as string | undefined) ?? "request_failed";
    const message = data.error ?? res.statusText ?? "Request failed.";
    throw new PrescriptionsApiError(res.status, code, message);
  }
  return data as T;
}

/**
 * GET /api/pharmacy/stock — tenant-scoped pharmacy inventory list.
 */
export async function listPharmacyStock(
  params: ListPharmacyStockParams = {},
): Promise<ListPharmacyStockResponse> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/pharmacy/stock`);
  if (params.search?.trim()) {
    url.searchParams.set("search", params.search.trim());
  }
  if (params.status) url.searchParams.set("status", params.status);
  if (params.lowStock) url.searchParams.set("lowStock", "true");
  if (params.underOrder) url.searchParams.set("underOrder", "true");
  if (params.discontinued) url.searchParams.set("discontinued", "true");
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.offset != null) {
    url.searchParams.set("offset", String(params.offset));
  }
  return await fetchJson<ListPharmacyStockResponse>(url.toString(), {
    method: "GET",
  });
}
