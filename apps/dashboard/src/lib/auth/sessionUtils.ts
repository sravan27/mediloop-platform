/**
 * Tiny browser-only auth helpers shared across logout paths.
 *
 * Slice 2 of the Supabase → Neon migration removed every Supabase-shaped
 * helper that used to live here (`storeSession`, `clearSession`,
 * `getSessionFromStorage`, `fetchUserPermissions`). Token persistence is now
 * owned by `authClient` / `v2SessionStorage`, profile + permission fetching is
 * owned by `useProfileFetch`, and cross-tab notification is the only thing
 * still useful to share.
 */

export type AuthBroadcastEventType = "LOGIN" | "LOGOUT" | "TOKEN_REFRESHED";

/**
 * Drop a tiny marker into localStorage so other tabs can react to login /
 * logout / refresh via the `storage` event. The payload itself is informational
 * — listeners react to the key changing, not to its contents.
 */
export const broadcastAuthEvent = (eventType: AuthBroadcastEventType): void => {
  try {
    const event = { type: eventType, timestamp: Date.now() };
    localStorage.setItem("last_auth_event", JSON.stringify(event));
  } catch (error) {
    console.error("[sessionUtils] Error broadcasting auth event:", error);
  }
};

/** Best-effort cookie wipe used by the logout flows. */
export const clearAllCookies = (): boolean => {
  try {
    const cookies = document.cookie.split(";");
    for (const raw of cookies) {
      const cookie = raw.trim();
      if (!cookie) continue;
      const eqPos = cookie.indexOf("=");
      const name = eqPos > -1 ? cookie.substring(0, eqPos).trim() : cookie;
      document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
    }
    return true;
  } catch (error) {
    console.error("[sessionUtils] Error clearing cookies:", error);
    return false;
  }
};
