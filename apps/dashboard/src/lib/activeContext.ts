import {
  isDeliveryLikeRole,
  isPharmacistLikeRole,
} from "@/utils/auth/professionalRoles";

/**
 * API origin for Mediloop Deno routes.
 *
 * In local dashboard dev, default to same-origin (`""`) so `/api/*` hits the
 * Vite proxy (`vite.config.ts` → localhost:8000). Set `VITE_API_URL` when the
 * API is hosted elsewhere.
 */
function resolveMediloopApiBase(): string {
  const explicit =
    import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL;
  if (explicit && String(explicit).trim()) {
    return String(explicit).replace(/\/$/, "");
  }
  if (import.meta.env.DEV && typeof window !== "undefined") {
    return "";
  }
  return "http://localhost:8000";
}

/** Use this for every Mediloop Deno API URL (matches other clients). */
export const MEDILOOP_API_BASE = resolveMediloopApiBase();

const API_BASE = MEDILOOP_API_BASE;

const ACTIVE_CONTEXT_KEY = "mediloop_active_context_v1";

/** In-memory mirror of React workspace state (avoids localStorage read races). */
let runtimeActiveContext: ActiveContextSelection | null = null;

export function setRuntimeActiveContext(
  value: ActiveContextSelection | null,
): void {
  runtimeActiveContext = value;
}

export interface WorkspaceMembershipContext {
  membership_id: string;
  tenant_id: string;
  role: string;
  status: string;
  is_active: boolean;
  is_default: boolean;
  created_at?: string | null;
  tenant: {
    id: string;
    name: string;
    tenant_type?: string | null;
    schema?: string | null;
    domain?: string | null;
    is_personal_health_owner?: boolean;
  };
}

export interface ActiveContextSelection {
  membershipId: string;
  tenantId: string;
}

export interface MyContextsResponse {
  user_id: string;
  memberships: WorkspaceMembershipContext[];
  current_context?: {
    tenantId: string;
    membershipId: string;
    tenantRole: string;
    source: "request_headers" | "legacy_jwt_membership";
  } | null;
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    localStorage.getItem("mediloop_access_token") ||
    localStorage.getItem("auth_token") ||
    null
  );
}

export function getStoredActiveContext(): ActiveContextSelection | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ACTIVE_CONTEXT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveContextSelection>;
    if (!parsed.membershipId || !parsed.tenantId) return null;
    return {
      membershipId: parsed.membershipId,
      tenantId: parsed.tenantId,
    };
  } catch {
    return null;
  }
}

export function setStoredActiveContext(value: ActiveContextSelection): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACTIVE_CONTEXT_KEY, JSON.stringify(value));
}

export function clearStoredActiveContext(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACTIVE_CONTEXT_KEY);
}

const PHARMACY_MEMBERSHIP_ROLES = new Set(["pharmacist", "pharmacy_owner"]);

const DELIVERY_MEMBERSHIP_ROLES = new Set([
  "delivery_admin",
  "delivery_dispatcher",
  "delivery_courier",
]);

const SUPPLIER_MEMBERSHIP_ROLES = new Set(["supplier_admin", "supplier_staff"]);

export function isPharmacyWorkspaceMembership(
  membership: WorkspaceMembershipContext | null | undefined,
): boolean {
  if (!membership?.is_active || membership.status !== "active") return false;
  const tenantType = membership.tenant.tenant_type?.toLowerCase() ?? "";
  const role = membership.role?.toLowerCase() ?? "";
  return tenantType === "pharmacy" && PHARMACY_MEMBERSHIP_ROLES.has(role);
}

/** Prefer the operational pharmacy tenant over personal-health for B2B stock flows. */
export function pickPharmacyWorkspace(
  memberships: WorkspaceMembershipContext[],
): ActiveContextSelection | null {
  const match = memberships.find(isPharmacyWorkspaceMembership);
  if (!match) return null;
  return {
    membershipId: match.membership_id,
    tenantId: match.tenant_id,
  };
}

export function isDeliveryWorkspaceMembership(
  membership: WorkspaceMembershipContext | null | undefined,
): boolean {
  if (!membership?.is_active || membership.status !== "active") return false;
  const tenantType = membership.tenant.tenant_type?.toLowerCase() ?? "";
  const role = membership.role?.toLowerCase() ?? "";
  return tenantType === "delivery_partner" &&
    DELIVERY_MEMBERSHIP_ROLES.has(role);
}

export function pickDeliveryWorkspace(
  memberships: WorkspaceMembershipContext[],
): ActiveContextSelection | null {
  const match = memberships.find(isDeliveryWorkspaceMembership);
  if (!match) return null;
  return {
    membershipId: match.membership_id,
    tenantId: match.tenant_id,
  };
}

export function isSupplierWorkspaceMembership(
  membership: WorkspaceMembershipContext | null | undefined,
): boolean {
  if (!membership?.is_active || membership.status !== "active") return false;
  const tenantType = membership.tenant.tenant_type?.toLowerCase() ?? "";
  const role = membership.role?.toLowerCase() ?? "";
  return tenantType === "supplier" && SUPPLIER_MEMBERSHIP_ROLES.has(role);
}

export function pickSupplierWorkspace(
  memberships: WorkspaceMembershipContext[],
): ActiveContextSelection | null {
  const match = memberships.find(isSupplierWorkspaceMembership);
  if (!match) return null;
  return {
    membershipId: match.membership_id,
    tenantId: match.tenant_id,
  };
}

/**
 * JWT role is not always the operational membership role (e.g. patient JWT + pharmacy membership).
 * Prefer an explicit pharmacist-like JWT; otherwise infer from pharmacy memberships.
 */
export function resolveProfessionalRoleHint(
  jwtRole: string | null | undefined,
  memberships: WorkspaceMembershipContext[] = [],
): string | null {
  const jwt = jwtRole?.trim().toLowerCase() || null;
  if (jwt && isPharmacistLikeRole(jwt)) return jwt;
  if (jwt && isDeliveryLikeRole(jwt)) return jwt;

  const pharmacyMembership = memberships.find(isPharmacyWorkspaceMembership);
  if (pharmacyMembership?.role) {
    return pharmacyMembership.role.toLowerCase();
  }

  const deliveryMembership = memberships.find(isDeliveryWorkspaceMembership);
  if (deliveryMembership?.role) {
    return deliveryMembership.role.toLowerCase();
  }

  return jwt;
}

export function resolveDefaultContext(
  memberships: WorkspaceMembershipContext[],
  currentContext?: MyContextsResponse["current_context"] | null,
  options?: { preferPharmacyWorkspace?: boolean },
): ActiveContextSelection | null {
  const activeMemberships = memberships.filter(
    (m) => m.is_active && m.status === "active",
  );
  if (!activeMemberships.length) return null;

  if (options?.preferPharmacyWorkspace) {
    const pharmacy = pickPharmacyWorkspace(activeMemberships);
    if (pharmacy) return pharmacy;
  }

  if (currentContext?.membershipId && currentContext?.tenantId) {
    const exists = activeMemberships.some(
      (m) =>
        m.membership_id === currentContext.membershipId &&
        m.tenant_id === currentContext.tenantId,
    );
    if (exists) {
      return {
        membershipId: currentContext.membershipId,
        tenantId: currentContext.tenantId,
      };
    }
  }

  const primary = activeMemberships.find((m) => m.is_default);
  if (primary) {
    return {
      membershipId: primary.membership_id,
      tenantId: primary.tenant_id,
    };
  }

  return {
    membershipId: activeMemberships[0].membership_id,
    tenantId: activeMemberships[0].tenant_id,
  };
}

export function buildAuthHeaders(
  baseHeaders?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = {
    ...(baseHeaders || {}),
  };

  const token = getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const active = runtimeActiveContext ?? getStoredActiveContext();
  if (active?.tenantId && active?.membershipId) {
    headers["X-Mediloop-Tenant-Id"] = active.tenantId;
    headers["X-Mediloop-Membership-Id"] = active.membershipId;
  }

  return headers;
}

export async function fetchMyContexts(): Promise<MyContextsResponse> {
  const token = getAccessToken();
  if (!token) {
    throw new Error("No authentication token available");
  }

  const res = await fetch(`${API_BASE}/api/auth/me/contexts`, {
    method: "GET",
    headers: buildAuthHeaders({ "Content-Type": "application/json" }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error || res.statusText);
  }

  return (await res.json()) as MyContextsResponse;
}
