/**
 * Delivery operational workspace DTOs — logistics only.
 *
 * Must never include medication names, prescription ids, diagnoses,
 * doctor notes, adherence, or payment internals.
 */

import type {
  DeliveryAssignmentSnapshot,
  DeliverySlaSnapshot,
  DeliveryServiceLevel,
} from "./deliveryGovernance.ts";
import type { DeliveryRouteEstimateView } from "./deliveryRouting.ts";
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
  assignment: DeliveryAssignmentSnapshot;
  sla: DeliverySlaSnapshot;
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

export interface DeliveryOperationalDetail extends DeliveryOperationalListItem {
  recipientType: "patient" | "trusted_person";
  recipientName: string | null;
  failureReason: DeliveryFailureReason | null;
  timeline: DeliveryOperationalTimelineEvent[];
  tokenExpiresAt: string;
  /** Cached route/ETA snapshot when available (read-only). */
  routeEstimate: DeliveryRouteEstimateView | null;
}

export interface DeliveryOperationalListResponse {
  items: DeliveryOperationalListItem[];
}

export interface AssignDeliveryBody {
  /** Required for UAT chain-of-custody: active courier user id. */
  courierUserId: string;
  /** Defaults to standard_24h when omitted. */
  serviceLevel?: DeliveryServiceLevel;
}

export interface MarkDeliveryFailedBody {
  failureReason: DeliveryFailureReason;
}

export interface CourierDeliveryScanBody {
  token: string;
  intent: "pickup" | "deliver" | "fail";
  recipientType?: "patient" | "trusted_person";
  recipientName?: string | null;
  failureReason?: string;
  geoLat?: number | null;
  geoLng?: number | null;
}
