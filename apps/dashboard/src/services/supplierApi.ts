/**
 * Supplier B2B portal API — Track A P3 (sanitized reads + fulfil actions).
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type SupplierPortalOrderStatus =
  | "submitted"
  | "acknowledged"
  | "shipped"
  | "partially_received"
  | "received"
  | "cancelled";

export interface ApiSanitizedSupplierOrderListItem {
  supplierOrderId: string;
  status: SupplierPortalOrderStatus;
  pharmacyDisplayName: string;
  buyerAccountCode: string | null;
  lineCount: number;
  submittedAt: string | null;
  acknowledgedAt: string | null;
  shippedAt: string | null;
  shipmentCarrier: string | null;
  shipmentTrackingNumber: string | null;
  receivedAt: string | null;
  expectedDeliveryDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiSanitizedSupplierOrderLine {
  orderItemId: string;
  medicationName: string;
  medicationCode: string;
  medicationCodeSystem: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityRemaining: number;
}

export interface ApiSanitizedSupplierOrderDetail
  extends ApiSanitizedSupplierOrderListItem {
  lineItems: ApiSanitizedSupplierOrderLine[];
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
    const code = (data.code as string | undefined) ?? "request_failed";
    const message = data.error ?? res.statusText ?? "Request failed.";
    throw new PrescriptionsApiError(res.status, code, message);
  }
  return data as T;
}

export async function listSupplierPortalOrders(params: {
  status?: SupplierPortalOrderStatus;
  limit?: number;
  offset?: number;
} = {}): Promise<{ items: ApiSanitizedSupplierOrderListItem[] }> {
  const url = new URL(`${MEDILOOP_API_BASE}/api/supplier/orders`);
  if (params.status) url.searchParams.set("status", params.status);
  if (params.limit != null) url.searchParams.set("limit", String(params.limit));
  if (params.offset != null) {
    url.searchParams.set("offset", String(params.offset));
  }
  return await fetchJson(url.toString(), { method: "GET" });
}

export async function getSupplierPortalOrder(
  orderId: string,
): Promise<ApiSanitizedSupplierOrderDetail> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/supplier/orders/${encodeURIComponent(orderId)}`,
    { method: "GET" },
  );
}

export async function acknowledgeSupplierPortalOrder(
  orderId: string,
): Promise<ApiSanitizedSupplierOrderDetail> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/supplier/orders/${
      encodeURIComponent(orderId)
    }/acknowledge`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    },
  );
}

export async function shipSupplierPortalOrder(
  orderId: string,
  body: { carrier?: string; trackingNumber?: string } = {},
): Promise<ApiSanitizedSupplierOrderDetail> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/supplier/orders/${
      encodeURIComponent(orderId)
    }/ship`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function cancelSupplierPortalOrder(
  orderId: string,
): Promise<ApiSanitizedSupplierOrderDetail> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/supplier/orders/${
      encodeURIComponent(orderId)
    }/cancel`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    },
  );
}
