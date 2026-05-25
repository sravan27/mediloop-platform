/**
 * Operational role for the active workspace — prefers active membership role
 * over JWT when they differ (e.g. patient JWT + delivery_courier membership).
 */

import { useAuth } from "@/hooks/auth/useAuth";
import { useWorkspaceContext } from "@/hooks/auth/useWorkspaceContext";
import {
  isDeliveryWorkspaceMembership,
  isPharmacyWorkspaceMembership,
} from "@/lib/activeContext";

export function useEffectiveWorkspaceRole(): { role: string } {
  const { userRole } = useAuth();
  const { activeMembership, memberships } = useWorkspaceContext();

  const jwt = userRole?.trim().toLowerCase() ?? "";

  if (activeMembership?.role) {
    const activeRole = activeMembership.role.toLowerCase();
    if (
      isDeliveryWorkspaceMembership(activeMembership) ||
      isPharmacyWorkspaceMembership(activeMembership)
    ) {
      return { role: activeRole };
    }
    if (activeRole) return { role: activeRole };
  }

  if (activeMembership && isDeliveryWorkspaceMembership(activeMembership)) {
    return { role: activeMembership.role?.toLowerCase() ?? jwt };
  }

  const deliveryMembership = memberships.find(isDeliveryWorkspaceMembership);
  if (deliveryMembership?.role) {
    return { role: deliveryMembership.role.toLowerCase() };
  }

  const pharmacyMembership = memberships.find(isPharmacyWorkspaceMembership);
  if (pharmacyMembership?.role) {
    return { role: pharmacyMembership.role.toLowerCase() };
  }

  return { role: jwt };
}

