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

export type DeliveryServiceLevel =
  | "express_4h"
  | "same_day"
  | "standard_24h"
  | "scheduled";

export type DeliverySlaStatus = "on_track" | "at_risk" | "breached";

export interface DeliveryAssignmentSnapshot {
  courierUserId: string | null;
  courierDisplayName: string | null;
  assignmentConfirmed: boolean;
  assignedAt: string | null;
}

export interface DeliverySlaSnapshot {
  serviceLevel: DeliveryServiceLevel | null;
  promisedBy: string | null;
  slaStatus: DeliverySlaStatus | null;
  slaAcceptedAt: string | null;
}

export interface ApiDeliveryOperationalListItem {
  deliveryId: string;
  packageReference: string;
  packageStatus: PackageStatus;
  deliveryStatus: DeliveryStatus;
  logistics: DeliveryLogisticsSnapshot;
  scan: DeliveryScanUiStatus;
  assignedToProvider: boolean;
  assignment: DeliveryAssignmentSnapshot;
  sla: DeliverySlaSnapshot;
  createdAt: string;
  updatedAt: string;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
}

export interface ApiDeliveryWorkspaceProfile {
  deliveryProviderId: string;
  legalName: string;
  tradingName: string | null;
  policyAcknowledgementRequired: boolean;
  currentPolicyVersion: string;
  policyVersion: string | null;
  policyAcceptedAt: string | null;
  onboardingStatus: string;
}

export interface ApiDeliveryCourier {
  userId: string;
  displayName: string;
  phone: string | null;
  status: "active" | "suspended" | "terminated";
  membershipRole: string;
  handlingAcknowledged: boolean;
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
  routeEstimate: DeliveryRouteEstimateView | null;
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
  body: { courierUserId: string; serviceLevel?: DeliveryServiceLevel },
): Promise<ApiDeliveryOperationalDetail> {
  return fetchJson(`/api/delivery/orders/${deliveryId}/assign`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function confirmDeliveryAssignment(
  deliveryId: string,
): Promise<ApiDeliveryOperationalDetail> {
  return fetchJson(`/api/delivery/orders/${deliveryId}/confirm-assignment`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getDeliveryWorkspace(): Promise<ApiDeliveryWorkspaceProfile> {
  return fetchJson("/api/delivery/workspace");
}

export async function acknowledgeDeliveryPolicy(): Promise<ApiDeliveryWorkspaceProfile> {
  return fetchJson("/api/delivery/workspace/policy/acknowledge", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function listDeliveryDrivers(): Promise<{ items: ApiDeliveryCourier[] }> {
  return fetchJson("/api/delivery/drivers");
}

export async function addDeliveryDriver(body: {
  email: string;
  displayName: string;
  phone?: string | null;
}): Promise<ApiDeliveryCourier> {
  return fetchJson("/api/delivery/drivers", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function updateDeliveryDriver(
  userId: string,
  body: {
    displayName?: string;
    phone?: string | null;
    status?: "active" | "suspended" | "terminated";
  },
): Promise<ApiDeliveryCourier> {
  return fetchJson(`/api/delivery/drivers/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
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

export interface DeliveryLocationPoint {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  heading: number | null;
  speedMps: number | null;
  recordedAt: string;
}

export interface DeliveryLocationLatestResponse {
  deliveryId: string;
  trackingActive: boolean;
  location: DeliveryLocationPoint | null;
}

export async function postDeliveryLocation(
  deliveryId: string,
  body: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
    heading?: number | null;
    speedMps?: number | null;
    recordedAt?: string;
  },
): Promise<DeliveryLocationPoint & { deliveryId: string }> {
  return fetchJson(`/api/delivery/orders/${encodeURIComponent(deliveryId)}/location`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function getDeliveryLocationLatest(
  deliveryId: string,
): Promise<DeliveryLocationLatestResponse> {
  return fetchJson(
    `/api/delivery/orders/${encodeURIComponent(deliveryId)}/location/latest`,
  );
}

export type DeliveryEtaStatus =
  | "on_track"
  | "at_risk"
  | "breached"
  | "unavailable";

export interface DeliveryRouteEstimateView {
  deliveryId: string;
  estimatedDistanceMeters: number | null;
  estimatedDurationSeconds: number | null;
  estimatedArrivalAt: string | null;
  etaConfidence: "estimated" | "unavailable";
  etaStatus: DeliveryEtaStatus;
  routingProvider: string;
  routePolyline: string | null;
  computedAt: string | null;
  etaLabel: string | null;
  remainingDistanceMeters: number | null;
  remainingDurationSeconds: number | null;
  navigation: {
    googleMapsUrl: string | null;
    wazeUrl: string | null;
    destination: { latitude: number; longitude: number } | null;
  } | null;
}

export async function getDeliveryRouteEstimate(
  deliveryId: string,
  refresh = false,
): Promise<DeliveryRouteEstimateView> {
  const q = refresh ? "?refresh=1" : "";
  return fetchJson(
    `/api/delivery/orders/${encodeURIComponent(deliveryId)}/route-estimate${q}`,
  );
}
