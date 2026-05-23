import type { PatientDeliveryEtaSummary } from "./deliveryRouting.ts";
import type { DeliveryStatus, PackageStatus } from "./statuses.ts";

export interface PostDeliveryLocationBody {
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  heading?: number | null;
  speedMps?: number | null;
  /** Client-captured time; server defaults to now() when omitted. */
  recordedAt?: string | null;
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

export interface DeliveryLocationHistoryResponse {
  deliveryId: string;
  trackingActive: boolean;
  items: DeliveryLocationPoint[];
}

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
  packageStatus: PackageStatus;
  trackingActive: boolean;
  trackingStoppedReason: PatientTrackingStoppedReason;
  lastLocation: DeliveryLocationPoint | null;
  /** First name only — no full identity. */
  courierLabel: string | null;
  eta: PatientDeliveryEtaSummary;
  pharmacyPickupLabel: string | null;
  deliveryAreaLabel: string | null;
}

/** Minimal broadcast payload for a future WebSocket channel. */
export interface DeliveryLocationBroadcastPayload {
  deliveryId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  heading: number | null;
  speedMps: number | null;
  recordedAt: string;
}
