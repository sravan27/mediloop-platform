/**
 * Delivery operational workspace DTOs — logistics only.
 *
 * Must never include medication names, prescription ids, diagnoses,
 * doctor notes, adherence, or payment internals.
 */

import type {
  DeliveryFailureReason,
  DeliveryStatus,
  PackageStatus,
} from "./statuses.ts";

export type DeliveryOperationalQueue =
  | "ready_for_pickup"
  | "assigned"
  | "in_transit"
  | "completed"
  | "all";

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

export interface DeliveryOperationalListItem {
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

export interface DeliveryOperationalDetail {
  deliveryId: string;
  packageReference: string;
  packageStatus: PackageStatus;
  deliveryStatus: DeliveryStatus;
  logistics: DeliveryLogisticsSnapshot;
  scan: DeliveryScanUiStatus;
  recipientType: "patient" | "trusted_person";
  recipientName: string | null;
  failureReason: DeliveryFailureReason | null;
  timeline: DeliveryOperationalTimelineEvent[];
  createdAt: string;
  updatedAt: string;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
  tokenExpiresAt: string;
}

export interface DeliveryOperationalListResponse {
  items: DeliveryOperationalListItem[];
}

export interface AssignDeliveryBody {
  /** Optional; defaults to the caller's delivery provider. */
  deliveryProviderId?: string;
}

export interface MarkDeliveryFailedBody {
  failureReason: DeliveryFailureReason;
}
