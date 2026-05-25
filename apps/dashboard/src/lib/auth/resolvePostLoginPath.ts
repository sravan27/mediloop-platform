import {
  isDeliveryLikeRole,
  isSupplierLikeRole,
} from "@/utils/auth/professionalRoles";

import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";

import type {

  ActiveContextSelection,

  WorkspaceMembershipContext,

} from "@/lib/activeContext";

import {

  isDeliveryWorkspaceMembership,

} from "@/lib/activeContext";



const MAX_RETURN_TO_LENGTH = 2048;

const PATIENT_LIKE_JWT_ROLES = new Set(["patient", "user"]);



/** True when `path` is a safe in-app relative path (no open redirects). */

export function isSafeInternalReturnTo(

  raw: string | null | undefined,

): boolean {

  if (!raw || typeof raw !== "string") return false;

  const trimmed = raw.trim();

  if (!trimmed || trimmed.length > MAX_RETURN_TO_LENGTH) return false;



  let path: string;

  try {

    path = decodeURIComponent(trimmed);

  } catch {

    return false;

  }



  const lower = path.toLowerCase();

  if (

    lower.includes("javascript:") ||

    lower.includes("data:") ||

    lower.includes("vbscript:")

  ) {

    return false;

  }



  if (!path.startsWith("/")) return false;

  if (path.startsWith("//")) return false;

  if (path.includes("://")) return false;

  if (path.includes("\\")) return false;

  if (/[\u0000-\u001F\u007F]/.test(path)) return false;



  return true;

}



export function isSupplierPortalPath(path: string): boolean {

  return path === "/supplier" || path.startsWith("/supplier/");

}



export function isDeliveryPortalPath(path: string): boolean {

  return path === "/delivery" || path.startsWith("/delivery/");

}



function decodeReturnToPath(raw: string): string | null {

  const trimmed = raw.trim();

  if (!isSafeInternalReturnTo(trimmed)) return null;

  try {

    return decodeURIComponent(trimmed);

  } catch {

    return null;

  }

}



function resolveLandingRole(options: {

  role?: string | null;

  memberships?: WorkspaceMembershipContext[];

  activeContext?: ActiveContextSelection | null;

}): string | null {

  const jwt = options.role?.trim().toLowerCase() || null;

  if (jwt && PATIENT_LIKE_JWT_ROLES.has(jwt)) return jwt;



  const memberships = options.memberships ?? [];

  if (options.activeContext) {

    const match = memberships.find(

      (m) =>

        m.membership_id === options.activeContext!.membershipId &&

        m.tenant_id === options.activeContext!.tenantId &&

        m.is_active &&

        m.status === "active",

    );

    if (match?.role) return match.role.toLowerCase();

  }



  if (jwt && !isDeliveryLikeRole(jwt)) {

    const delivery = memberships.find(isDeliveryWorkspaceMembership);

    if (delivery?.role) return delivery.role.toLowerCase();

  }



  return jwt;

}



/**

 * Resolve post-login navigation: honor safe `returnTo` when role allows,

 * otherwise fall back to role-based landing (membership-aware).

 */

export function resolvePostLoginPath(options: {

  returnTo?: string | null;

  role?: string | null;

  dbDashboardRoute?: string | null;

  memberships?: WorkspaceMembershipContext[];

  activeContext?: ActiveContextSelection | null;

}): string {

  const landingRole = resolveLandingRole({

    role: options.role,

    memberships: options.memberships,

    activeContext: options.activeContext,

  });



  const fallback = getDashboardRouteByRole(

    landingRole,

    options.dbDashboardRoute,

  );

  const path = options.returnTo

    ? decodeReturnToPath(options.returnTo)

    : null;

  if (!path) return fallback;



  if (isSupplierPortalPath(path) && !isSupplierLikeRole(landingRole)) {

    return fallback;

  }



  if (isDeliveryPortalPath(path) && !isDeliveryLikeRole(landingRole)) {

    return fallback;

  }



  return path;

}



/** Build `/login?returnTo=…` for unauthenticated protected-route redirects. */

export function buildLoginPathWithReturnTo(

  intendedPath: string,

): string {

  if (!isSafeInternalReturnTo(intendedPath)) {

    return "/login";

  }

  const params = new URLSearchParams({ returnTo: intendedPath });

  return `/login?${params.toString()}`;

}


