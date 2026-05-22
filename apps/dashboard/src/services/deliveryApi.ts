/**
 * Delivery operational workspace API client.
 * Logistics-only payloads — no medication or prescription fields.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type DeliveryOperationalQueue =
  | "ready_for_pickup"
  | "assigned"
  | "in_transit"
  | "completed"
  | "all";

export type DeliveryStatus =
  | "pending_assignment"
  | "assigned"
  | "picked_up"
  | "in_transit"
  | "delivered"
  | "failed"
  | "returned_to_pharmacy";

export type PackageStatus =
  | "created"
  | "items_verified"
  | "sealed"
  | "picked_up"
  | "delivered"
  | "returned";

export type DeliveryFailureReason =
  | "patient_absent"
  | "qr_missing"
  | "address_issue"
  | "package_damaged"
  | "refused"
  | "other";

export interface DeliveryLogisticsSnapshot {
  pharmacyPickupLabel: string;
  deliveryAreaLabel: string | null;
  deliveryAddressLine: string | null;
  deliveryContactPhone: string | null;
  deliveryInstructions: string | null;
}

export interface DeliveryScanUiStatus {
  qrRequiredForPickup: boolean;
  qrRequiredForDeliver: boolean;
  tokenExpired: boolean;
  hasActiveToken: boolean;
}

export interface ApiDeliveryOperationalListItem {
  deliveryId: string;
  packageReference: string;
  packageStatus: PackageStatus;
  deliveryStatus: DeliveryStatus;
  logistics: DeliveryLogisticsSnapshot;
  scan: DeliveryScanUiStatus;
  assignedToProvider: boolean;
  createdAt: string;
  updatedAt: string;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
}

export interface DeliveryOperationalTimelineEvent {
  key: string;
  label: string;
  at: string | null;
  done: boolean;
}

export interface ApiDeliveryOperationalDetail extends ApiDeliveryOperationalListItem {
  recipientType: "patient" | "trusted_person";
  recipientName: string | null;
  failureReason: DeliveryFailureReason | null;
  timeline: DeliveryOperationalTimelineEvent[];
  tokenExpiresAt: string;
}

async function fetchJson<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const headers = buildAuthHeaders({
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  });
  const res = await fetch(`${MEDILOOP_API_BASE}${path}`, { ...init, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new PrescriptionsApiError(
      typeof body.error === "string" ? body.error : res.statusText,
      res.status,
      typeof body.code === "string" ? body.code : undefined,
      body.details,
    );
  }
  return body as T;
}

export async function listDeliveryOrders(input?: {
  queue?: DeliveryOperationalQueue;
  limit?: number;
}): Promise<{ items: ApiDeliveryOperationalListItem[] }> {
  const sp = new URLSearchParams();
  if (input?.queue && input.queue !== "all") sp.set("queue", input.queue);
  if (input?.limit) sp.set("limit", String(input.limit));
  const q = sp.toString();
  return fetchJson(`/api/delivery/orders${q ? `?${q}` : ""}`);
}

export async function getDeliveryOrder(
  deliveryId: string,
): Promise<ApiDeliveryOperationalDetail> {
  return fetchJson(`/api/delivery/orders/${deliveryId}`);
}

export async function assignDeliveryOrder(
  deliveryId: string,
): Promise<ApiDeliveryOperationalDetail> {
  return fetchJson(`/api/delivery/orders/${deliveryId}/assign`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function markDeliveryInTransit(
  deliveryId: string,
): Promise<ApiDeliveryOperationalDetail> {
  return fetchJson(`/api/delivery/orders/${deliveryId}/mark-in-transit`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function markDeliveryFailed(
  deliveryId: string,
  failureReason: DeliveryFailureReason,
): Promise<ApiDeliveryOperationalDetail> {
  return fetchJson(`/api/delivery/orders/${deliveryId}/mark-failed`, {
    method: "POST",
    body: JSON.stringify({ failureReason }),
  });
}
