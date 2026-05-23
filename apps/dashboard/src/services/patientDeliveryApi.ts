/**
 * Patient-safe delivery live tracking API.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import type { DeliveryLocationPoint } from "@/services/deliveryApi";
import type { DeliveryStatus } from "@/services/ordersApi";

export type PatientTrackingStoppedReason =
  | "delivered"
  | "failed"
  | "returned"
  | "not_started"
  | null;

export interface PatientDeliveryTrackingView {
  deliveryId: string;
  orderId: string;
  deliveryStatus: DeliveryStatus;
  packageStatus: string;
  trackingActive: boolean;
  trackingStoppedReason: PatientTrackingStoppedReason;
  lastLocation: DeliveryLocationPoint | null;
  courierLabel: string | null;
  eta: {
    etaConfidence: "estimated" | "unavailable";
    etaStatus: "on_track" | "at_risk" | "breached" | "unavailable";
    estimatedArrivalAt: string | null;
    etaLabel: string | null;
    remainingDurationSeconds: number | null;
  };
  pharmacyPickupLabel: string | null;
  deliveryAreaLabel: string | null;
}

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${MEDILOOP_API_BASE}${path}`, {
    headers: buildAuthHeaders(),
  });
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

export async function getPatientDeliveryTracking(
  deliveryId: string,
): Promise<PatientDeliveryTrackingView> {
  return fetchJson(
    `/api/patient/deliveries/${encodeURIComponent(deliveryId)}/tracking`,
  );
}
