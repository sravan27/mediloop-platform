/**
 * Pharmacy inventory API — list (PR A), movements + adjustments (PR B).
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

export type InventorySortKey = "low_stock" | "name" | "updated";

export interface ApiPharmacyStockListItem {
  id: string;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  medicationCatalogId: string | null;
  catalogDisplayName: string | null;
  batchNumber: string | null;
  quantityAvailable: number;
  quantityReserved: number;
  reorderThreshold: number;
  availabilityStatus: PharmacyStockAvailabilityStatus;
  isLowStock: boolean;
  hasPendingSupplierOrder: boolean;
  expectedRestockDate: string | null;
  lastMovementAt: string | null;
  expiryDate: string | null;
  prescriptionRequired: boolean;
  securedPrescriptionRequired: boolean;
  controlledSubstanceFlag: boolean;
  isMarketplaceEligible: boolean;
  hasMarketplaceListing: boolean;
  isParapharmacy: boolean;
}

export interface ListPharmacyStockParams {
  search?: string;
  status?: PharmacyStockAvailabilityStatus;
  lowStock?: boolean;
  underOrder?: boolean;
  discontinued?: boolean;
  sortBy?: InventorySortKey;
  sortDir?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export interface ListPharmacyStockResponse {
  items: ApiPharmacyStockListItem[];
  total: number;
}

export interface PharmacyStockInventorySummary {
  totalStockItems: number;
  lowStockCount: number;
  expiringSoonCount: number;
  linkedToDatabankCount: number;
  pendingReorderProposalCount: number;
}

export type PharmacyStockAdjustKind =
  | "correction"
  | "damaged"
  | "lost"
  | "expired"
  | "received"
  | "reservation_release";

export type StockMovementType =
  | "initial_stock"
  | "supplier_order_received"
  | "reserved_for_order"
  | "reservation_released"
  | "sold"
  | "returned"
  | "expired"
  | "damaged"
  | "manual_adjustment";

export interface ApiStockMovement {
  id: string;
  pharmacyTenantId: string;
  stockItemId: string;
  movementType: StockMovementType;
  quantityDelta: number;
  reason: string;
  relatedOrderId: string | null;
  relatedSupplierOrderId: string | null;
  actorUserId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ApiPharmacyStockItemDetail {
  id: string;
  pharmacyTenantId: string;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  quantityAvailable: number;
  quantityReserved: number;
  reorderThreshold: number;
  availabilityStatus: PharmacyStockAvailabilityStatus;
  batchNumber: string | null;
}

export interface StockMovementsResponse {
  stockItem: ApiPharmacyStockItemDetail;
  movements: ApiStockMovement[];
}

export interface AdjustPharmacyStockParams {
  kind: PharmacyStockAdjustKind;
  quantityDelta?: number;
  quantity?: number;
  note: string;
}

export interface AdjustPharmacyStockResponse {
  stockItem: ApiPharmacyStockItemDetail;
  movement: ApiStockMovement;
  quantitiesBefore: {
    quantityAvailable: number;
    quantityReserved: number;
  };
  quantitiesAfter: {
    quantityAvailable: number;
    quantityReserved: number;
  };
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
    const body = data as {
      error?: string;
      message?: string;
      detail?: string;
      code?: string;
    };
    const code = body.code ?? "request_failed";
    const message =
      body.error ??
      body.message ??
      body.detail ??
      res.statusText ??
      "Request failed.";
    throw new PrescriptionsApiError(res.status, code, message);
  }
  return data as T;
}

/**
 * GET /api/pharmacy/stock — tenant-scoped pharmacy inventory list.
 */
/**
 * GET /api/pharmacy/stock/summary — low-stock and pending proposal counts.
 */
export async function getPharmacyStockSummary(): Promise<
  PharmacyStockInventorySummary
> {
  return await fetchJson<PharmacyStockInventorySummary>(
    `${MEDILOOP_API_BASE}/api/pharmacy/stock/summary`,
    { method: "GET" },
  );
}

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
  if (params.sortBy) url.searchParams.set("sortBy", params.sortBy);
  if (params.sortDir) url.searchParams.set("sortDir", params.sortDir);
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.offset != null) {
    url.searchParams.set("offset", String(params.offset));
  }
  return await fetchJson<ListPharmacyStockResponse>(url.toString(), {
    method: "GET",
  });
}

export async function listPharmacyStockMovements(
  stockItemId: string,
  params: { limit?: number } = {},
): Promise<StockMovementsResponse> {
  const url = new URL(
    `${MEDILOOP_API_BASE}/api/pharmacy/stock/${
      encodeURIComponent(stockItemId)
    }/movements`,
  );
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  return await fetchJson<StockMovementsResponse>(url.toString(), {
    method: "GET",
  });
}

export async function adjustPharmacyStock(
  stockItemId: string,
  body: AdjustPharmacyStockParams,
): Promise<AdjustPharmacyStockResponse> {
  return await fetchJson<AdjustPharmacyStockResponse>(
    `${MEDILOOP_API_BASE}/api/pharmacy/stock/${
      encodeURIComponent(stockItemId)
    }/adjust`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export interface CreateStockFromCatalogParams {
  medicationCatalogId?: string;
  code?: string;
  codeSystem?: string;
  quantityAvailable: number;
  quantityReserved?: number;
  reorderThreshold?: number;
  salePrice?: number | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  supplierReference?: string | null;
  locationCode?: string | null;
  allowExpiredBatch?: boolean;
}

export interface MedicationCatalogStockSummary {
  medicationCatalogId: string;
  code: string;
  codeSystem: string;
  normalizedDisplayName: string;
  sourceSystem: string | null;
  prescriptionRequired: boolean;
  securedPrescriptionRequired: boolean;
  controlledSubstanceFlag: boolean;
}

export interface CreateStockFromCatalogResponse {
  stockItem: ApiPharmacyStockItemDetail & {
    medicationCatalogId?: string | null;
    availabilityStatus?: PharmacyStockAvailabilityStatus;
  };
  movement: ApiStockMovement;
  catalog: MedicationCatalogStockSummary;
  warnings: string[];
}

export async function createPharmacyStockFromMedicationCatalog(
  body: CreateStockFromCatalogParams,
): Promise<CreateStockFromCatalogResponse> {
  return await fetchJson<CreateStockFromCatalogResponse>(
    `${MEDILOOP_API_BASE}/api/pharmacy/stock/from-medication-catalog`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export interface LinkStockToCatalogParams {
  medicationCatalogId?: string;
  code?: string;
  codeSystem?: string;
}

export interface LinkStockToCatalogResponse {
  stockItem: ApiPharmacyStockItemDetail & {
    medicationCatalogId?: string | null;
  };
  catalog: MedicationCatalogStockSummary;
  warnings: string[];
}

export async function linkPharmacyStockToMedicationCatalog(
  stockItemId: string,
  body: LinkStockToCatalogParams,
): Promise<LinkStockToCatalogResponse> {
  return await fetchJson<LinkStockToCatalogResponse>(
    `${MEDILOOP_API_BASE}/api/pharmacy/stock/${
      encodeURIComponent(stockItemId)
    }/link-medication-catalog`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}
