import { clearV2SessionStorageKeys } from "@/lib/auth/v2SessionStorage";
import { clearStoredActiveContext } from "@/lib/activeContext";

/**
 * Clears every client-side key used by Neon JWT (V2) auth + legacy mirrors.
 *
 * IMPORTANT: also clears `mediloop_active_context_v1` (the stored
 * `X-Mediloop-Tenant-Id` / `X-Mediloop-Membership-Id` selection). When the DB
 * is re-seeded or a different account logs in on the same browser, the stored
 * membership/tenant pair points at rows that no longer belong to the current
 * user; without clearing it, every authenticated request keeps sending those
 * stale headers and the activeContext middleware rejects them with 403,
 * which loops the user back to /login forever.
 */
export function clearAllV2LocalAuthStorage(): void {
  clearV2SessionStorageKeys();
  localStorage.removeItem("auth_token");
  localStorage.removeItem("mediloop_session_sync");
  localStorage.removeItem("mediloop_v2_user");
  clearStoredActiveContext();
}
