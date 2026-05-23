import type { Delivery } from "../types/delivery.ts";
import type { DeliveryStatus } from "../types/statuses.ts";

const TERMINAL_STATUSES = new Set<DeliveryStatus>([
  "delivered",
  "failed",
  "returned_to_pharmacy",
]);

const ACTIVE_STATUSES = new Set<DeliveryStatus>([
  "assigned",
  "picked_up",
  "in_transit",
]);

export function isDeliveryActiveForLocationTracking(
  delivery: Pick<Delivery, "status" | "assignmentConfirmedAt">,
): boolean {
  if (TERMINAL_STATUSES.has(delivery.status)) return false;
  if (delivery.status === "pending_assignment") return false;
  if (delivery.status === "assigned") {
    return Boolean(delivery.assignmentConfirmedAt);
  }
  return ACTIVE_STATUSES.has(delivery.status);
}

export function validateCoordinates(
  latitude: number,
  longitude: number,
): { ok: true } | { ok: false; reason: string } {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return { ok: false, reason: "latitude must be between -90 and 90." };
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { ok: false, reason: "longitude must be between -180 and 180." };
  }
  return { ok: true };
}

export function maskCourierDisplayName(displayName: string | null): string | null {
  if (!displayName?.trim()) return null;
  const first = displayName.trim().split(/\s+/)[0];
  return first || null;
}
