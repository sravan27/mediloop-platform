
import { getPreferredDashboardMode } from "@/utils/dashboard/dashboardMode";

/**
 * Get the appropriate dashboard route for a user based on their role
 * @param role The user role
 * @param dbDashboardRoute Optional home path from public.roles.dashboard_route
 * @returns The correct dashboard route for the role
 */
export function getDashboardRouteByRole(
  role?: string | null,
  dbDashboardRoute?: string | null,
): string {
  if (!role) {
    return dbDashboardRoute || "/dashboard";
  }

  switch (role.toLowerCase()) {
    case "doctor": {
      const preferredMode = getPreferredDashboardMode("doctor");
      return preferredMode === "patient"
        ? "/dashboard?mode=patient"
        : "/doctor/doctor-dashboard";
    }
    case "cabinet_owner":
    case "doctor_owner": {
      const preferredMode = getPreferredDashboardMode("doctor");
      return preferredMode === "patient"
        ? "/dashboard?mode=patient"
        : "/doctor/doctor-dashboard";
    }
    case "pharmacist": {
      const preferredMode = getPreferredDashboardMode("pharmacist");
      return preferredMode === "patient" ? "/dashboard?mode=patient" : "/dashboard";
    }
    case "pharmacy_owner": {
      const preferredMode = getPreferredDashboardMode("pharmacist");
      return preferredMode === "patient" ? "/dashboard?mode=patient" : "/dashboard";
    }
    case "supplier_admin":
    case "supplier_staff":
      return "/supplier/orders";
    case "delivery_admin":
    case "delivery_dispatcher":
    case "delivery_courier":
      return "/delivery/orders";
    case "superadmin":
      return dbDashboardRoute || "/superadmin/dashboard";
    case "user":
    case "patient":
    default:
      return dbDashboardRoute || "/dashboard";
  }
}
