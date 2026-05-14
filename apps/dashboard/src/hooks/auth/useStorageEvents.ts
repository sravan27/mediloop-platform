
import { useCallback } from 'react';
import { useSessionManagement } from './useSessionManagement';
import { hasV2SessionStorage } from '@/lib/auth/bootstrapV2Profile';

const V2_STORAGE_PREFIXES = [
  'mediloop_',
  'auth_token',
  'mediloop_session_sync',
  'mediloop_v2_user',
];

function isV2AuthStorageKey(key: string | null): boolean {
  if (!key) return false;
  if (key === 'auth_token' || key === 'mediloop_session_sync' || key === 'mediloop_v2_user') {
    return true;
  }
  return V2_STORAGE_PREFIXES.some((p) => key.startsWith(p));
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

  const handleTokenUpdate = useCallback((_e: Event) => {
    if (hasV2SessionStorage()) {
      void hydrateV2FromStorage();
    }
  }, [hydrateV2FromStorage]);

  return {
    handleStorageChange,
    handleTokenUpdate
  };
};
