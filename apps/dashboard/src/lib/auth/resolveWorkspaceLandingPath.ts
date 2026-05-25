import type { WorkspaceMembershipContext } from "@/lib/activeContext";
import {
  isDeliveryWorkspaceMembership,
  isPharmacyWorkspaceMembership,
} from "@/lib/activeContext";
import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";

/**
 * Landing route after workspace switch — uses membership role, not JWT alone.
 */
export function resolveWorkspaceLandingPath(
  membership: WorkspaceMembershipContext,
): string {
  if (isDeliveryWorkspaceMembership(membership)) {
    return "/delivery/orders";
  }
  if (isPharmacyWorkspaceMembership(membership)) {
    return "/dashboard";
  }
  return getDashboardRouteByRole(membership.role);
}
