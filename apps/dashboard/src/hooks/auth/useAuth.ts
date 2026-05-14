import { useCallback } from "react";
import { useRecoilState, useRecoilValue } from "recoil";
import { authState } from "@/store/auth/atoms";
import {
  isAuthenticatedSelector,
  isLoadingSelector,
  isPharmacistSelector,
  userPermissionsSelector,
  userRoleSelector,
} from "@/store/auth/selectors";

/**
 * Hook for reading the V2 (Neon-backed) auth state stored in Recoil.
 *
 * Anything that needs to actively re-validate the session should call
 * `hydrateV2FromStorage` from `useSessionManagement` directly — the legacy
 * `refreshSession` wrapper around `supabase.auth.getSession()` was removed in
 * Slice 2 of the Supabase → Neon migration since no consumer ever called it.
 */
export const useAuth = () => {
  const [authData] = useRecoilState(authState);

  const isAuthenticated = useRecoilValue(isAuthenticatedSelector);
  const userRole = useRecoilValue(userRoleSelector);
  const permissions = useRecoilValue(userPermissionsSelector);
  const isLoading = useRecoilValue(isLoadingSelector);
  const isPharmacist = useRecoilValue(isPharmacistSelector);

  const hasPermission = useCallback(
    (permission: string) => {
      if (isLoading) return false;
      return permissions.includes(permission);
    },
    [permissions, isLoading],
  );

  return {
    isAuthenticated,
    userRole,
    permissions,
    isLoading,
    hasPermission,
    user: authData.user,
    profile: authData.profile,
    isPharmacist,
  };
};

export default useAuth;
