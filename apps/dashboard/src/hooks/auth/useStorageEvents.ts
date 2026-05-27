
import { useCallback } from 'react';
import { useSessionManagement } from './useSessionManagement';
import { hasV2SessionStorage } from '@/lib/auth/bootstrapV2Profile';
import { getLastHydratedSessionKey } from '@/lib/auth/sessionHydration';
import { V2_SESSION_STORAGE_KEYS } from '@/lib/auth/v2SessionStorage';

function isV2AuthStorageKey(key: string | null): boolean {
  if (!key) return false;
  return (
    key === V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN ||
    key === V2_SESSION_STORAGE_KEYS.REFRESH_TOKEN ||
    key === V2_SESSION_STORAGE_KEYS.USER_ID ||
    key === "auth_token" ||
    key === "mediloop_session_sync" ||
    key === "mediloop_v2_user"
  );
}

export const useStorageEvents = () => {
  const { hydrateV2FromStorage } = useSessionManagement();

  const handleStorageChange = useCallback((e: StorageEvent) => {
    if (!e.key) return;

    if (isV2AuthStorageKey(e.key)) {
      console.debug('[StorageEvents] V2 auth storage changed in another tab');
      void hydrateV2FromStorage();
      return;
    }

    if (e.key.includes('auth-token')) {
      console.debug('[StorageEvents] Legacy Supabase auth key changed — ignoring (Neon JWT only)');
    }

    if (e.key === 'last_auth_event' && e.newValue) {
      try {
        const event = JSON.parse(e.newValue) as { type?: string };
        if (event.type === 'LOGOUT') {
          window.dispatchEvent(new CustomEvent('mediloop-auth-logout'));
        } else if (event.type === 'LOGIN' || event.type === 'TOKEN_REFRESHED') {
          void hydrateV2FromStorage();
        }
      } catch (error) {
        console.error('Error processing auth event:', error);
      }
    }
  }, [hydrateV2FromStorage]);

  const handleTokenUpdate = useCallback((e: Event) => {
    if (!hasV2SessionStorage()) return;

    const detail = (e as CustomEvent<{ accessToken?: string }>).detail;
    const accessToken =
      detail?.accessToken ||
      localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
      localStorage.getItem("auth_token");
    const userId = localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID);
    if (!accessToken || !userId) return;

    const sessionKey = `${userId}|${accessToken}`;
    if (sessionKey === getLastHydratedSessionKey()) {
      return;
    }

    void hydrateV2FromStorage();
  }, [hydrateV2FromStorage]);

  return {
    handleStorageChange,
    handleTokenUpdate
  };
};
