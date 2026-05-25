import { useSessionRefreshV2 } from "@/hooks/useSessionRefreshV2";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";
import { updateV2AccessToken } from "@/lib/auth/v2SessionStorage";

/**
 * Mounts proactive JWT refresh scheduling (enabled via feature flag in main.tsx).
 */
export function SessionRefreshBridge() {
  const accessToken =
    typeof window !== "undefined"
      ? localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
        localStorage.getItem("auth_token")
      : null;
  const refreshToken =
    typeof window !== "undefined"
      ? localStorage.getItem(V2_SESSION_STORAGE_KEYS.REFRESH_TOKEN) ||
        accessToken
      : null;

  useSessionRefreshV2(accessToken, refreshToken, {
    enabled: Boolean(accessToken && refreshToken),
    onTokenRefreshed: (newAccessToken) => {
      updateV2AccessToken(newAccessToken);
      window.dispatchEvent(
        new CustomEvent("mediloop-token-update", {
          detail: { accessToken: newAccessToken },
        }),
      );
    },
    onSessionExpired: () => {
      console.warn("[SessionRefreshBridge] refresh exhausted — logging out");
      window.dispatchEvent(new CustomEvent("mediloop-auth-logout"));
    },
  });

  return null;
}
