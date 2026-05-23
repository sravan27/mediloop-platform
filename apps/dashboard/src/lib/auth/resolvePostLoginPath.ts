import {
  isDeliveryLikeRole,
  isSupplierLikeRole,
} from "@/utils/auth/professionalRoles";
import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";
import type { WorkspaceMembershipContext } from "@/lib/activeContext";
import { isDeliveryWorkspaceMembership } from "@/lib/activeContext";

const MAX_RETURN_TO_LENGTH = 2048;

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

function decodeReturnToPath(raw: string): string | null {
  const trimmed = raw.trim();
  if (!isSafeInternalReturnTo(trimmed)) return null;
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return null;
  }
}

/**
 * Resolve post-login navigation: honor safe `returnTo` when role allows,
 * otherwise fall back to role-based landing.
 */
export function resolvePostLoginPath(options: {
  returnTo?: string | null;
  role?: string | null;
  dbDashboardRoute?: string | null;
  memberships?: WorkspaceMembershipContext[];
}): string {
  const deliveryMembership = options.memberships?.find(
    isDeliveryWorkspaceMembership,
  );
  const roleForLanding =
    options.role && !isDeliveryLikeRole(options.role) && deliveryMembership
      ? deliveryMembership.role
      : options.role;

  const fallback = getDashboardRouteByRole(
    roleForLanding,
    options.dbDashboardRoute,
  );
  const path = options.returnTo
    ? decodeReturnToPath(options.returnTo)
    : null;
  if (!path) return fallback;

  if (isSupplierPortalPath(path) && !isSupplierLikeRole(options.role)) {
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
