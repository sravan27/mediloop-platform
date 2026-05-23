/**
 * Operational role for the active workspace — prefers delivery membership role
 * over JWT when they differ (e.g. patient JWT + delivery_courier membership).
 */

import { useAuth } from "@/hooks/auth/useAuth";
import { useWorkspaceContext } from "@/hooks/auth/useWorkspaceContext";
import { isDeliveryWorkspaceMembership } from "@/lib/activeContext";

export function useEffectiveWorkspaceRole(): { role: string } {
  const { userRole } = useAuth();
  const { activeMembership, memberships } = useWorkspaceContext();

  const jwt = userRole?.trim().toLowerCase() ?? "";

  if (activeMembership && isDeliveryWorkspaceMembership(activeMembership)) {
    return { role: activeMembership.role?.toLowerCase() ?? jwt };
  }

  const deliveryMembership = memberships.find(isDeliveryWorkspaceMembership);
  if (deliveryMembership?.role) {
    return { role: deliveryMembership.role.toLowerCase() };
  }

  if (activeMembership?.role) {
    return { role: activeMembership.role.toLowerCase() };
  }

  return { role: jwt };
}
