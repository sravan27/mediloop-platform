/**
 * Delivery operational workspace — role capabilities.
 */

export const DELIVERY_MEMBERSHIP_ROLES = [
  "delivery_admin",
  "delivery_dispatcher",
  "delivery_courier",
] as const;

export type DeliveryMembershipRole = (typeof DELIVERY_MEMBERSHIP_ROLES)[number];

export function isDeliveryMembershipRole(
  role: string | null | undefined,
): role is DeliveryMembershipRole {
  if (!role) return false;
  return DELIVERY_MEMBERSHIP_ROLES.includes(
    role.toLowerCase() as DeliveryMembershipRole,
  );
}

export function canAssignDeliveries(role: string): boolean {
  const r = role.toLowerCase();
  return r === "delivery_admin" ||
    r === "delivery_dispatcher" ||
    r === "delivery_courier";
}

export function canMarkInTransit(role: string): boolean {
  const r = role.toLowerCase();
  return r === "delivery_admin" ||
    r === "delivery_dispatcher" ||
    r === "delivery_courier";
}

export function canMarkFailed(role: string): boolean {
  const r = role.toLowerCase();
  return r === "delivery_admin" || r === "delivery_dispatcher";
}

export function canManageDeliveryCouriers(role: string): boolean {
  const r = role.toLowerCase();
  return r === "delivery_admin" || r === "delivery_dispatcher";
}

export function canAcknowledgeDeliveryPolicy(role: string): boolean {
  return role.toLowerCase() === "delivery_admin";
}
