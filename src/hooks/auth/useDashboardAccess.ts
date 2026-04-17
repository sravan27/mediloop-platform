import { useQuery } from "@tanstack/react-query";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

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
 * Loads dashboard eligibility and canonical route from the API (backed by public.roles).
 */
export function useDashboardAccess(enabled: boolean) {
  return useQuery({
    queryKey: ["auth", "me", "dashboard-access"],
    enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<DashboardAccessPayload> => {
      const token = resolveAccessToken();
      if (!token) {
        throw new Error("No access token");
      }
      const res = await fetch(`${API_BASE}/api/auth/me/dashboard-access`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        throw new Error("Unauthorized");
      }
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }
      const body = (await res.json()) as DashboardAccessPayload;
      return {
        has_dashboard: Boolean(body.has_dashboard),
        dashboard_route: body.dashboard_route ?? null,
        role: body.role ?? null,
      };
    },
  });
}
