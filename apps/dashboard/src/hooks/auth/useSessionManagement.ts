import { useCallback } from "react";
import { useSetRecoilState } from "recoil";
import { authState, type AuthUser } from "@/store/auth/atoms";
import { fetchProfileForV2Jwt } from "./useProfileFetch";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";
import { clearAllV2LocalAuthStorage } from "@/lib/auth/clearV2AuthStorage";
import { readBootstrapProfileFromV2Storage } from "@/lib/auth/bootstrapV2Profile";
import {
  clearSessionHydrationCache,
  runThrottledHydrate,
} from "@/lib/auth/sessionHydration";

/**
 * Owns the cold-start hydration of Recoil from the JWT + user_id sitting in
 * localStorage after a Neon-backed login.
 *
 * Slice 2 of the migration removed the legacy `updateAuthState(session)` path
 * that translated `supabase.auth.Session` objects into Recoil. The only live
 * caller of that path was the (now-deleted) `AuthContext.tsx`; everything else
 * already drives Recoil via `hydrateV2FromStorage`.
 */
export const useSessionManagement = () => {
  const setAuth = useSetRecoilState(authState);

  /** Wipe every localStorage key the V2 auth client knows about. */
  const clearAllV2AuthStorage = () => {
    clearAllV2LocalAuthStorage();
  };

  /**
   * Cold-start: Recoil is empty, but V2 login left JWT + user id in
   * localStorage. We always require a fresh `/api/auth/profile` response and
   * verify that the returned `id` (and, when both sides have one, the `email`)
   * actually matches what is stored locally. If they drift we wipe the keys
   * and force re-login — this is what prevents a stale doctor session from
   * surviving when the DB has been re-seeded with the same email under a
   * different role.
   */
  const hydrateV2FromStorage = useCallback(async (): Promise<boolean> => {
    const accessToken =
      localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
      localStorage.getItem("auth_token");
    const userId = localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID);

    if (!accessToken || !userId) {
      return false;
    }

    return runThrottledHydrate(userId, accessToken, async () => {
    const outcome = await fetchProfileForV2Jwt(userId, accessToken);
    if (outcome.status === "unauthorized") {
      console.warn(
        "[SessionManagement] V2 profile rejected by backend (401/403) — clearing local session",
      );
      clearAllV2AuthStorage();
      clearSessionHydrationCache();
      return false;
    }
    if (outcome.status === "failed") {
      const boot = readBootstrapProfileFromV2Storage(userId);
      if (boot) {
        setAuth({
          user: boot.user,
          profile: boot.profile,
          permissions: boot.permissions,
          isLoading: false,
        });
        console.warn(
          "[SessionManagement] V2 profile API unavailable; bootstrapped from mediloop_v2_user (offline-tolerant fallback — first authenticated request will re-validate)",
        );
        return true;
      }
      return false;
    }

    // Drift check 1: server-returned profile.id must match the localStorage
    // user id. A mismatch usually means storage was overwritten by a stale
    // tab / different login on the same browser.
    const fetchedId = outcome.profile?.id ? String(outcome.profile.id) : null;
    if (fetchedId && fetchedId !== userId) {
      console.warn(
        "[SessionManagement] /api/auth/profile id does not match stored userId — clearing local session",
        { stored: userId, fetched: fetchedId },
      );
      clearAllV2AuthStorage();
      clearSessionHydrationCache();
      return false;
    }

    let email = outcome.profile.email || "";
    let cachedEmail = "";
    try {
      const raw = localStorage.getItem("mediloop_v2_user");
      if (raw) {
        const u = JSON.parse(raw) as { email?: string };
        cachedEmail = u.email || "";
      }
    } catch {
      /* ignore — corrupt JSON is treated as "no cached email" */
    }
    if (!email) email = cachedEmail;

    // Drift check 2: when both sides have an email, they must agree. This
    // catches the swapped-emails-after-truncate scenario even if the backend
    // briefly fails open on the JWT cross-check (e.g. transient DB error).
    if (
      email &&
      cachedEmail &&
      email.toLowerCase() !== cachedEmail.toLowerCase()
    ) {
      console.warn(
        "[SessionManagement] /api/auth/profile email differs from cached email — clearing local session",
        { stored: cachedEmail, fetched: email },
      );
      clearAllV2AuthStorage();
      clearSessionHydrationCache();
      return false;
    }

    const minimalUser: AuthUser = {
      id: userId,
      email: email || undefined,
    };

    setAuth({
      user: minimalUser,
      profile: outcome.profile,
      permissions: outcome.permissions,
      isLoading: false,
    });
    console.debug("[SessionManagement] Hydrated Recoil from V2 JWT storage");
    return true;
    });
  }, [setAuth]);

  return { hydrateV2FromStorage };
};

export default useSessionManagement;
