/**
 * Pharmacy supplier reorder API — Inventory PR C.
 *
 * Reorder proposals (read + owner approve/reject) and supplier orders
 * (read + owner create). Capability-gated on the backend.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type ReorderProposalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "ordered";

export type SupplierOrderStatus =
  | "draft"
  | "submitted"
  | "partially_received"
  | "received"
  | "cancelled";

export interface ApiReorderProposalCatalogLink {
  productId: string;
  supplierTenantId: string;
  supplierLegalName: string;
  supplierTradingName: string | null;
  supplierSku: string;
  displayName: string;
  unitPrice: string;
  currency: string;
  packSize: number;
  regulatoryType: string;
}

export interface ApiReorderProposalListItem {
  id: string;
  pharmacyTenantId: string;
  stockItemId: string;
  suggestedQuantity: number;
  reason: string;
  status: ReorderProposalStatus;
  approvedByUserId: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  resultingSupplierOrderId: string | null;
  b2bSupplierProductId: string | null;
  createdAt: string;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  linkedCatalogProduct: ApiReorderProposalCatalogLink | null;
}

export interface ApiSupplierOrderListItem {
  id: string;
  pharmacyTenantId: string;
  supplierId: string | null;
  status: SupplierOrderStatus;
  expectedDeliveryDate: string | null;
  createdByUserId: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  lineCount: number;
}

export interface ApiPharmacyB2bCatalogProduct {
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
  availabilityStatus: string;
  regulatoryType: string;
  visibility: string;
  medicationCatalogId: string | null;
}

export interface ApiSupplierOrderItem {
  id: string;
  supplierOrderId: string;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number | null;
  expectedDeliveryDate: string | null;
  b2bSupplierProductId: string | null;
  supplierSku: string | null;
  packSize: number | null;
  currency: string | null;
  regulatoryType: string | null;
  createdAt: string;
}

export interface ApiSupplierOrder {
  id: string;
  pharmacyTenantId: string;
  supplierId: string | null;
  status: SupplierOrderStatus;
  expectedDeliveryDate: string | null;
  createdByUserId: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  receivedAt: string | null;
  cancelledAt: string | null;
}

export interface ApiSupplierOrderActors {
  createdByUserId: string;
  submittedByUserId: string | null;
  receivedByUserId: string | null;
}

export interface ApiSupplierOrderStockReceipt {
  movementId: string;
  stockItemId: string;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  quantityReceived: number;
  actorUserId: string | null;
  receivedAt: string;
}

export interface SupplierOrderDetailResponse {
  order: ApiSupplierOrder;
  items: ApiSupplierOrderItem[];
  actors?: ApiSupplierOrderActors;
  stockReceipts?: ApiSupplierOrderStockReceipt[];
}

export interface ApiSupplierOrderStockImpact {
  orderItemId: string;
  stockItemId: string;
  medicationCode: string;
  medicationCodeSystem: string;
  quantityReceived: number;
  quantityAvailableBefore: number;
  quantityAvailableAfter: number;
}

export interface ReceiveSupplierOrderResponse extends SupplierOrderDetailResponse {
  stockImpacts: ApiSupplierOrderStockImpact[];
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

export async function listReorderProposals(params: {
  status?: ReorderProposalStatus;
  limit?: number;
  offset?: number;
} = {}): Promise<{ items: ApiReorderProposalListItem[] }> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/pharmacy/reorder-proposals`);
  if (params.status) url.searchParams.set("status", params.status);
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.offset != null) {
    url.searchParams.set("offset", String(params.offset));
  }
  return await fetchJson(url.toString(), { method: "GET" });
}

export async function approveReorderProposal(
  proposalId: string,
  body: {
    quantity?: number;
    notes?: string;
    expectedDeliveryDate?: string;
  } = {},
): Promise<{
  proposal: ApiReorderProposalListItem;
  supplierOrder: SupplierOrderDetailResponse;
}> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/pharmacy/reorder-proposals/${
      encodeURIComponent(proposalId)
    }/approve`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function rejectReorderProposal(
  proposalId: string,
  body: { rejectionReason: string },
): Promise<{ proposal: ApiReorderProposalListItem }> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/pharmacy/reorder-proposals/${
      encodeURIComponent(proposalId)
    }/reject`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function listSupplierOrders(params: {
  status?: SupplierOrderStatus;
  limit?: number;
  offset?: number;
} = {}): Promise<{ items: ApiSupplierOrderListItem[] }> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/pharmacy/supplier-orders`);
  if (params.status) url.searchParams.set("status", params.status);
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.offset != null) {
    url.searchParams.set("offset", String(params.offset));
  }
  return await fetchJson(url.toString(), { method: "GET" });
}

export async function getSupplierOrder(
  orderId: string,
): Promise<SupplierOrderDetailResponse> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/pharmacy/supplier-orders/${
      encodeURIComponent(orderId)
    }`,
    { method: "GET" },
  );
}

export async function submitSupplierOrder(
  orderId: string,
): Promise<SupplierOrderDetailResponse> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/pharmacy/supplier-orders/${
      encodeURIComponent(orderId)
    }/submit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    },
  );
}

export async function receiveSupplierOrder(
  orderId: string,
  body: {
    lines?: Array<{ orderItemId: string; quantityReceived?: number }>;
  } = {},
): Promise<ReceiveSupplierOrderResponse> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/pharmacy/supplier-orders/${
      encodeURIComponent(orderId)
    }/receive`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function fetchPharmacySupplierCatalog(
  supplierTenantId: string,
  params: { search?: string; limit?: number } = {},
): Promise<{ items: ApiPharmacyB2bCatalogProduct[]; supplierTenantId: string }> {
  const url = new URL(
    `${MEDILOOP_API_BASE}/api/pharmacy/suppliers/${
      encodeURIComponent(supplierTenantId)
    }/catalog`,
  );
  if (params.search) url.searchParams.set("search", params.search);
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  return await fetchJson(url.toString(), { method: "GET" });
}

export async function cancelSupplierOrder(
  orderId: string,
): Promise<SupplierOrderDetailResponse> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/pharmacy/supplier-orders/${
      encodeURIComponent(orderId)
    }/cancel`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
  );
}

export async function searchPharmacySupplierProducts(params: {
  search?: string;
  supplierTenantId?: string;
  regulatoryType?: string;
  limit?: number;
} = {}): Promise<{ items: ApiPharmacyB2bCatalogProduct[] }> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/pharmacy/suppliers/products`);
  if (params.search) url.searchParams.set("search", params.search);
  if (params.supplierTenantId) {
    url.searchParams.set("supplierTenantId", params.supplierTenantId);
  }
  if (params.regulatoryType) {
    url.searchParams.set("regulatoryType", params.regulatoryType);
  }
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  return await fetchJson(url.toString(), { method: "GET" });
}

export async function createSupplierOrder(body: {
  notes?: string;
  expectedDeliveryDate?: string;
  supplierId?: string;
  items: Array<{
    b2bSupplierProductId?: string;
    medicationCode?: string;
    medicationCodeSystem?: string;
    medicationName?: string;
    quantityOrdered: number;
    unitCost?: number;
    expectedDeliveryDate?: string;
  }>;
}): Promise<SupplierOrderDetailResponse> {
  return await fetchJson(`${MEDILOOP_API_BASE}/api/pharmacy/supplier-orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
