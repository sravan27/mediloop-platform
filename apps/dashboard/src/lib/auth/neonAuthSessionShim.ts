/**
 * Neon-backed session checks — no Supabase. Used by polling / visibility /
 * cross-tab listeners so they share one implementation.
 */
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";
import { fetchProfileForV2Jwt } from "@/hooks/auth/useProfileFetch";
import { wasSessionHydratedRecently } from "@/lib/auth/sessionHydration";

export type V2SessionPing = "ok" | "unauthorized" | "failed" | "noop";

/** Returns `noop` when no V2 tokens are present (not an error). */
export async function pingV2SessionValidity(): Promise<
  V2SessionPing
> {
  if (typeof window === "undefined") return "noop";
  const accessToken =
    localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
    localStorage.getItem("auth_token");
  const userId = localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID);
  if (!accessToken || !userId) return "noop";

  if (wasSessionHydratedRecently()) {
    return "ok";
  }

  const outcome = await fetchProfileForV2Jwt(userId, accessToken);
  if (outcome.status === "ok") return "ok";
  if (outcome.status === "unauthorized") return "unauthorized";
  return "failed";
}
