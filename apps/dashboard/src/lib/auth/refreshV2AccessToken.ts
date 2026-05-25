import { authClientV2 } from "@/lib/authClientV2";
import {
  updateV2AccessToken,
  V2_SESSION_STORAGE_KEYS,
} from "@/lib/auth/v2SessionStorage";

export type RefreshV2AccessTokenResult =
  | { ok: true; accessToken: string }
  | { ok: false; reason: "no_token" | "refresh_failed" };

/**
 * Rotate the stored V2 access token using the refresh token (or access token
 * fallback when the backend issues a single token).
 */
export async function refreshV2AccessToken(): Promise<RefreshV2AccessTokenResult> {
  if (typeof window === "undefined") {
    return { ok: false, reason: "no_token" };
  }

  const refreshToken =
    localStorage.getItem(V2_SESSION_STORAGE_KEYS.REFRESH_TOKEN) ||
    localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
    localStorage.getItem("auth_token");

  if (!refreshToken) {
    return { ok: false, reason: "no_token" };
  }

  try {
    const response = await authClientV2.refreshToken(refreshToken);
    const next = response.data?.accessToken;
    if (response.success && next) {
      updateV2AccessToken(next);
      window.dispatchEvent(
        new CustomEvent("mediloop-token-update", {
          detail: { accessToken: next },
        }),
      );
      return { ok: true, accessToken: next };
    }
  } catch (err) {
    console.warn("[refreshV2AccessToken] refresh failed:", err);
  }

  return { ok: false, reason: "refresh_failed" };
}
