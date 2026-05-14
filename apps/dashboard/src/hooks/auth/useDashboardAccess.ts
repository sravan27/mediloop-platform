import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRecoilValue } from "recoil";
import { authState } from "@/store/auth/atoms";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

/**
 * Hard cap so a slow / hung backend doesn't leave the dashboard spinner
 * spinning forever. 12s is generous for a healthy Neon roundtrip but well
 * under any user's "this is broken, I'm leaving" threshold.
 */
const DASHBOARD_ACCESS_DEADLINE_MS = 12_000;

function resolveAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
    localStorage.getItem("auth_token") ||
    null
  );
}

export type DashboardAccessPayload = {
  has_dashboard: boolean;
  dashboard_route: string | null;
  role: string | null;
};

/**
 * Returns a `DashboardAccessPayload` derived from the already-hydrated Recoil
 * profile, or `null` if the profile isn't loaded yet / the relevant fields
 * are missing.
 *
 * Background — this used to be a second backend round-trip on every dashboard
 * mount, but the same three fields (`has_dashboard`, `dashboard_route`, `role`)
 * are already returned by `GET /api/auth/profile` and stored on
 * `authState.profile`. On Neon free-tier each duplicated round-trip costs
 * ~1s and could starve the other one, manifesting as the dashboard
 * "Loading your dashboard..." spinner hanging for 2s+ before resolving. By
 * deriving from Recoil we drop one full network call from the cold-start
 * critical path.
 */
function dashboardAccessFromProfile(
  profile: ReturnType<typeof useRecoilValue<typeof authState>>["profile"],
): DashboardAccessPayload | null {
  if (!profile) return null;
  const hasDash = profile.has_dashboard;
  const route = profile.dashboard_route;
  if (typeof hasDash !== "boolean") return null;
  return {
    has_dashboard: hasDash,
    dashboard_route: typeof route === "string" ? route : null,
    role: typeof profile.role === "string" ? profile.role : null,
  };
}

/**
 * Loads dashboard eligibility and canonical route.
 *
 * Strategy:
 * 1. If `authState.profile` already carries `has_dashboard` (definite boolean)
 *    we derive synchronously — zero round-trips.
 * 2. Otherwise fall back to `GET /api/auth/me/dashboard-access` (legacy path
 *    for environments where the profile didn't carry the dashboard flags,
 *    e.g. an offline-tolerant `mediloop_v2_user` bootstrap before the API
 *    has been reachable).
 *
 * Defensive notes:
 * - Hard 12s deadline on the API fallback so the spinner can't hang forever.
 * - `retry: 1` so a single transient blip auto-retries before falling through
 *   to the unauthorized redirect; we don't want users staring at /unauthorized
 *   because Neon was 1.3s slower than usual.
 * - `console.debug` traces let the user / us see exactly when the call fires
 *   and whether it came from cache, profile, or network.
 */
export function useDashboardAccess(enabled: boolean) {
  const auth = useRecoilValue(authState);
  const fromProfile = useMemo(
    () => dashboardAccessFromProfile(auth.profile),
    [auth.profile],
  );

  const apiQuery = useQuery({
    queryKey: ["auth", "me", "dashboard-access"],
    // Only hit the API when (a) the caller wants the data, (b) auth is settled,
    // and (c) we couldn't derive from the profile. This is the common-case
    // optimization that drops a full round-trip from dashboard cold start.
    enabled: enabled && !auth.isLoading && fromProfile === null,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<DashboardAccessPayload> => {
      const token = resolveAccessToken();
      if (!token) {
        throw new Error("No access token");
      }
      const ctrl = new AbortController();
      const timer = window.setTimeout(
        () => ctrl.abort(),
        DASHBOARD_ACCESS_DEADLINE_MS,
      );
      console.debug("[useDashboardAccess] firing GET /api/auth/me/dashboard-access (profile fallback)");
      const startedAt = performance.now();
      try {
        const res = await fetch(`${API_BASE}/api/auth/me/dashboard-access`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: ctrl.signal,
        });
        if (res.status === 401) {
          throw new Error("Unauthorized");
        }
        if (!res.ok) {
          const text = await res.text();
          throw new Error(text || `HTTP ${res.status}`);
        }
        const body = (await res.json()) as DashboardAccessPayload;
        console.debug(
          "[useDashboardAccess] resolved in",
          Math.round(performance.now() - startedAt),
          "ms",
          {
            has_dashboard: body.has_dashboard,
            dashboard_route: body.dashboard_route,
            role: body.role,
          },
        );
        return {
          has_dashboard: Boolean(body.has_dashboard),
          dashboard_route: body.dashboard_route ?? null,
          role: body.role ?? null,
        };
      } catch (err) {
        const elapsed = Math.round(performance.now() - startedAt);
        if (ctrl.signal.aborted) {
          console.warn(
            `[useDashboardAccess] aborted after ${DASHBOARD_ACCESS_DEADLINE_MS}ms (was waiting for backend response)`,
          );
          throw new Error(
            `Dashboard access request timed out after ${DASHBOARD_ACCESS_DEADLINE_MS}ms`,
          );
        }
        console.warn(
          `[useDashboardAccess] failed after ${elapsed}ms:`,
          err,
        );
        throw err;
      } finally {
        window.clearTimeout(timer);
      }
    },
  });

  // Synthesize a `useQuery`-shaped result so call sites (Dashboard.tsx,
  // ProtectedDashboard.tsx) keep working without changes when the profile
  // path resolves the data. We mark it as `data`, `isLoading: false`,
  // `isError: false`, never refetched. The fallback query is shadowed.
  if (fromProfile) {
    return {
      ...apiQuery,
      data: fromProfile,
      // TanStack Query v5: callers still gate on `isLoading`; keep false here.
      isLoading: false,
      isPending: false,
      isError: false,
      isSuccess: true,
      error: null,
      status: "success" as const,
    };
  }

  // While auth is still bootstrapping there's no profile yet AND we don't
  // want to fire the API call (it'd race the profile fetch). Keep the caller
  // in a loading state until either path resolves.
  if (enabled && auth.isLoading) {
    return {
      ...apiQuery,
      data: undefined,
      isLoading: true,
      isPending: true,
      isError: false,
      isSuccess: false,
      error: null,
      status: "pending" as const,
    };
  }

  // TanStack Query v5 — `isLoading` on `UseQueryResult` is no longer the right
  // gate for "initial fetch in flight" (that's `isPending`). Dashboard.tsx and
  // ProtectedDashboard.tsx destructure `isLoading` to decide whether to show
  // the shell spinner. If we spread `apiQuery` as-is, `isLoading` is often
  // false while `data` is still undefined → those routes `return null` and
  // the user sees a blank white screen while `/api/auth/me/dashboard-access`
  // or `/api/auth/profile` is still pending.
  return {
    ...apiQuery,
    isLoading: apiQuery.isPending,
    isPending: apiQuery.isPending,
  };
}
