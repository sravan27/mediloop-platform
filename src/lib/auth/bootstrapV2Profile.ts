import type { AuthUser } from "@/store/auth/atoms";
import type { UserProfile } from "@/types/user";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";

const V2_USER_JSON_KEY = "mediloop_v2_user";

/**
 * Mirror of the backend's role→dashboard mapping in
 * `databaseService.fetchAppSessionProfile` (the `CASE LOWER(role)` branch).
 * Keeping it in lockstep here means the Recoil bootstrap profile already
 * carries `has_dashboard` / `dashboard_route` and `useDashboardAccess` does
 * not need to fire a fallback `GET /api/auth/me/dashboard-access` while the
 * full profile fetch is still in flight — that fallback is what was leaving
 * the dashboard spinner hanging on first paint.
 *
 * If you change this table, change the SQL `CASE` in
 * `backend/shared/services/databaseService.ts#fetchAppSessionProfile` too.
 */
const ROLE_TO_DASHBOARD: Record<
  string,
  { has_dashboard: boolean; dashboard_route: string | null }
> = {
  patient: { has_dashboard: true, dashboard_route: "/dashboard" },
  doctor: { has_dashboard: true, dashboard_route: "/doctor/dashboard" },
  pharmacist: { has_dashboard: true, dashboard_route: "/pharmacy/dashboard" },
  superadmin: { has_dashboard: true, dashboard_route: "/superadmin/dashboard" },
  cabinet_owner: { has_dashboard: true, dashboard_route: "/doctor/dashboard" },
  doctor_owner: { has_dashboard: true, dashboard_route: "/doctor/dashboard" },
  pharmacy_owner: {
    has_dashboard: true,
    dashboard_route: "/pharmacy/dashboard",
  },
};

function dashboardFlagsForRole(role: string): {
  has_dashboard: boolean;
  dashboard_route: string | null;
} {
  return (
    ROLE_TO_DASHBOARD[role] ?? { has_dashboard: false, dashboard_route: null }
  );
}

/**
 * Read JWT payload claims without verifying the signature (offline bootstrap
 * only). Backend embeds `role` — used when `mediloop_v2_user` omits `role`.
 */
function roleClaimFromAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  const token =
    localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
    localStorage.getItem("auth_token");
  if (!token || token.split(".").length < 2) return null;
  try {
    let b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4;
    if (pad) b64 += "=".repeat(4 - pad);
    const json = atob(b64);
    const o = JSON.parse(json) as Record<string, unknown>;
    const r = o.role;
    return typeof r === "string" && r.trim() !== ""
      ? r.trim().toLowerCase()
      : null;
  } catch {
    return null;
  }
}

function profileShell(
  userId: string,
  role: string,
  full_name: string | null,
  email: string | null,
): UserProfile {
  const r = role.toLowerCase();
  const { has_dashboard, dashboard_route } = dashboardFlagsForRole(r);
  return {
    id: userId,
    role: r,
    role_id: null,
    full_name,
    email,
    avatar_url: null,
    date_of_birth: null,
    city: null,
    auth_method: "password",
    is_blocked: false,
    doctor_logo_url: null,
    doctor_signature_url: null,
    pharmacist_stamp_url: null,
    pharmacist_signature_url: null,
    cns_card_front: null,
    cns_card_back: null,
    cns_number: null,
    deleted_at: null,
    created_at: null,
    updated_at: null,
    license_number: null,
    phone_number: null,
    address: null,
    pharmacy_id: null,
    pharmacy_name: null,
    pharmacy_logo_url: null,
    email_verified: null,
    has_dashboard,
    dashboard_route,
  };
}

/**
 * When `/api/auth/profile` is unreachable but login persisted `mediloop_v2_user`,
 * build Recoil-shaped auth so the app does not block on a stuck profile fetch.
 */
export function readBootstrapProfileFromV2Storage(userId: string): {
  user: AuthUser;
  profile: UserProfile;
  permissions: string[];
} | null {
  if (typeof window === "undefined") return null;
  const storedId = localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID);
  if (!storedId || storedId !== userId) return null;
  const raw = localStorage.getItem(V2_USER_JSON_KEY);
  if (!raw) return null;
  try {
    const u = JSON.parse(raw) as {
      id?: string;
      email?: string;
      role?: string;
      full_name?: string;
      fullName?: string;
    };
    if (u.id && u.id !== userId) return null;

    let role = "";
    if (typeof u.role === "string" && u.role.trim() !== "") {
      role = u.role.trim().toLowerCase();
    } else {
      role = roleClaimFromAccessToken() ?? "";
    }
    if (!role) {
      console.warn("[bootstrapV2Profile] No role found in localStorage or JWT — returning null to force a fresh fetch");
      return null;
    }

    const displayName =
      (typeof u.full_name === "string" && u.full_name ? u.full_name : null) ??
      (typeof u.fullName === "string" && u.fullName ? u.fullName : null);

    const profile = profileShell(userId, role, displayName, u.email ?? null);
    const user: AuthUser = { id: userId, email: u.email };
    return { user, profile, permissions: [] };
  } catch {
    return null;
  }
}

export function hasV2SessionStorage(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) &&
      localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID),
  );
}
