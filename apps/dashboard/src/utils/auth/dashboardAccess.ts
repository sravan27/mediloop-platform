/**
 * When the user is on the unified `/dashboard` shell but their role home is elsewhere
 * (e.g. superadmin), return that path so the client can redirect.
 * Doctor/pharmacist keep using `/dashboard` for the unified shell even though
 * `public.roles.dashboard_route` may point at friendly `/doctor/dashboard` or `/pharmacy/dashboard`.
 */
export function redirectTargetFromUnifiedDashboard(
  pathname: string,
  dashboardRoute: string | null,
): string | null {
  if (!dashboardRoute || pathname !== "/dashboard") return null;
  if (dashboardRoute === "/dashboard") return null;
  if (
    dashboardRoute === "/doctor/dashboard" ||
    dashboardRoute === "/pharmacy/dashboard"
  ) {
    return null;
  }
  return dashboardRoute;
}
