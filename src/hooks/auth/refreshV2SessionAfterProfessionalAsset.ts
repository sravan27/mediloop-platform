import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";
import { fetchProfileForV2Jwt } from "@/hooks/auth/useProfileFetch";
import { AuthState } from "@/store/auth/atoms";
import { SetterOrUpdater } from "recoil";

/** Refreshes V2 session profile (signed URLs) after stamp/signature/avatar R2 changes. */
export function refreshV2SessionAfterProfessionalAsset(
  setAuth: SetterOrUpdater<AuthState>,
): Promise<void> {
  const userId = localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID) ?? "";
  const accessToken =
    localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
    localStorage.getItem("auth_token");
  if (!userId || !accessToken) return Promise.resolve();
  return fetchProfileForV2Jwt(userId, accessToken).then((r) => {
    if (r.status === "ok") {
      setAuth((prev) => ({
        ...prev,
        profile: r.profile,
        permissions: r.permissions,
      }));
    }
  });
}
