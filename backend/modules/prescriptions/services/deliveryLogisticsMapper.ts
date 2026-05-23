/**
 * Whitelist logistics fields from package/delivery metadata for the
 * delivery operational workspace. Never pass through raw metadata blobs.
 */

import type { Delivery } from "../types/delivery.ts";
import type {
  DeliveryAssignmentSnapshot,
  DeliverySlaSnapshot,
} from "../types/deliveryGovernance.ts";
import type {
  DeliveryLogisticsSnapshot,
  DeliveryOperationalDetail,
  DeliveryOperationalListItem,
  DeliveryOperationalTimelineEvent,
  DeliveryScanUiStatus,
} from "../types/deliveryOperational.ts";
import { computeSlaStatus } from "./deliverySlaService.ts";
import type { DeliveryOperationalDbRow } from "../repositories/deliveryRepository.ts";

const LOGISTICS_STRING_KEYS = [
  "deliveryAreaLabel",
  "deliveryCity",
  "deliveryAddressLine",
  "deliveryContactPhone",
  "deliveryInstructions",
  "pickupPharmacyLabel",
] as const;

function readLogisticsString(
  sources: Record<string, unknown>[],
  key: (typeof LOGISTICS_STRING_KEYS)[number],
): string | null {
  for (const src of sources) {
    const v = src[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

export function buildLogisticsSnapshot(
  row: DeliveryOperationalDbRow,
): DeliveryLogisticsSnapshot {
  const sources = [
    row.packageMetadata,
    row.delivery.metadata,
  ];
  const area =
    readLogisticsString(sources, "deliveryAreaLabel") ??
    readLogisticsString(sources, "deliveryCity");

  return {
    pharmacyPickupLabel:
      readLogisticsString(sources, "pickupPharmacyLabel") ??
      row.pharmacyTenantName,
    deliveryAreaLabel: area,
    deliveryAddressLine: readLogisticsString(sources, "deliveryAddressLine"),
    deliveryContactPhone: readLogisticsString(sources, "deliveryContactPhone"),
    deliveryInstructions: readLogisticsString(sources, "deliveryInstructions"),
  };
}

export function buildScanUiStatus(
  delivery: Delivery,
  packageStatus: string,
): DeliveryScanUiStatus {
  const now = Date.now();
  const expires = Date.parse(delivery.tokenExpiresAt);
  const tokenExpired = Number.isFinite(expires) && expires < now &&
    !["delivered", "failed", "returned_to_pharmacy"].includes(delivery.status);
  const open = ["pending_assignment", "assigned", "picked_up", "in_transit"]
    .includes(delivery.status);

  return {
    qrRequiredForPickup: open &&
      packageStatus === "sealed" &&
      ["pending_assignment", "assigned"].includes(delivery.status),
    qrRequiredForDeliver: open &&
      ["picked_up", "in_transit"].includes(delivery.status),
    tokenExpired,
    hasActiveToken: open && !tokenExpired,
  };
}

function buildTimeline(
  delivery: Delivery,
): DeliveryOperationalTimelineEvent[] {
  return [
    {
      key: "created",
      label: "Delivery created",
      at: delivery.createdAt,
      done: true,
    },
    {
      key: "assigned",
      label: "Assigned to provider",
      at: delivery.status !== "pending_assignment" ? delivery.updatedAt : null,
      done: delivery.status !== "pending_assignment",
    },
    {
      key: "picked_up",
      label: "Picked up at pharmacy",
      at: delivery.pickedUpAt,
      done: Boolean(delivery.pickedUpAt),
    },
    {
      key: "in_transit",
      label: "In transit",
      at: delivery.status === "in_transit" ? delivery.updatedAt : null,
      done: ["in_transit", "delivered", "failed", "returned_to_pharmacy"]
        .includes(delivery.status),
    },
    {
      key: "delivered",
      label: "Delivered",
      at: delivery.deliveredAt,
      done: delivery.status === "delivered",
    },
    {
      key: "failed",
      label: "Unable to deliver",
      at: delivery.failedAt,
      done: delivery.status === "failed",
    },
    {
      key: "returned",
      label: "Returned to pharmacy",
      at: delivery.status === "returned_to_pharmacy" ? delivery.updatedAt : null,
      done: delivery.status === "returned_to_pharmacy",
    },
  ];
}

function buildAssignmentSnapshot(
  row: DeliveryOperationalDbRow,
): DeliveryAssignmentSnapshot {
  const { delivery } = row;
  return {
    courierUserId: delivery.assignedCourierUserId,
    courierDisplayName: row.assignedCourierDisplayName,
    assignmentConfirmed: Boolean(delivery.assignmentConfirmedAt),
    assignedAt: delivery.assignedAt,
  };
}

function buildSlaSnapshot(delivery: Delivery): DeliverySlaSnapshot {
  const slaStatus = (delivery.slaStatus ??
    computeSlaStatus({
      promisedBy: delivery.promisedBy,
      deliveryStatus: delivery.status,
      deliveredAt: delivery.deliveredAt,
    })) as DeliverySlaSnapshot["slaStatus"];

  return {
    serviceLevel: (delivery.serviceLevel ??
      null) as DeliverySlaSnapshot["serviceLevel"],
    promisedBy: delivery.promisedBy,
    slaStatus,
    slaAcceptedAt: delivery.slaAcceptedAt,
  };
}

export function toOperationalListItem(
  row: DeliveryOperationalDbRow,
  viewerProviderId: string,
): DeliveryOperationalListItem {
  const { delivery } = row;
  return {
    deliveryId: delivery.id,
    packageReference: row.packageReference,
    packageStatus: row.packageStatus as DeliveryOperationalListItem["packageStatus"],
    deliveryStatus: delivery.status,
    logistics: buildLogisticsSnapshot(row),
    scan: buildScanUiStatus(delivery, row.packageStatus),
    assignedToProvider: delivery.deliveryProviderId === viewerProviderId,
    assignment: buildAssignmentSnapshot(row),
    sla: buildSlaSnapshot(delivery),
    createdAt: delivery.createdAt,
    updatedAt: delivery.updatedAt,
    pickedUpAt: delivery.pickedUpAt,
    deliveredAt: delivery.deliveredAt,
    failedAt: delivery.failedAt,
  };
}

export function toOperationalDetail(
  row: DeliveryOperationalDbRow,
  viewerProviderId: string,
): DeliveryOperationalDetail {
  const { delivery } = row;
  const base = toOperationalListItem(row, viewerProviderId);
  return {
    ...base,
    recipientType: delivery.recipientType,
    recipientName: delivery.recipientName,
    failureReason: delivery.failureReason,
    timeline: buildTimeline(delivery),
    tokenExpiresAt: delivery.tokenExpiresAt,
    routeEstimate: null,
  };
}

/** Assert API payloads never leak forbidden clinical keys. */
export function assertNoClinicalLeak(payload: Record<string, unknown>): void {
  const forbidden = [
    "medication",
    "prescription",
    "diagnosis",
    "patientName",
    "patientAddress",
    "adherence",
    "payment",
    "orderId",
    "patientId",
  ];
  const json = JSON.stringify(payload).toLowerCase();
  for (const key of forbidden) {
    if (json.includes(key.toLowerCase())) {
      throw new Error(`delivery_operational_leak:${key}`);
    }
  }
}
