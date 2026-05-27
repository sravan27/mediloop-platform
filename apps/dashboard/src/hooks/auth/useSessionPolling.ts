
import { useEffect, useRef } from 'react';
import { hasV2SessionStorage } from '@/lib/auth/bootstrapV2Profile';
import {
  pingV2SessionValidity,
} from '@/lib/auth/neonAuthSessionShim';
import { clearAllV2LocalAuthStorage } from '@/lib/auth/clearV2AuthStorage';
import { refreshV2AccessToken } from '@/lib/auth/refreshV2AccessToken';

/** Periodic JWT validity check via `/api/auth/profile` — Neon only. */
export const useSessionPolling = () => {
  const sessionPollingRef = useRef<number | null>(null);

  useEffect(() => {
    if (sessionPollingRef.current) {
      window.clearInterval(sessionPollingRef.current);
    }

    sessionPollingRef.current = window.setInterval(async () => {
      try {
        if (document.visibilityState !== 'visible') return;
        if (!hasV2SessionStorage()) return;

        let ping = await pingV2SessionValidity();
        if (ping === 'unauthorized') {
          const refreshed = await refreshV2AccessToken();
          if (refreshed.ok) {
            ping = await pingV2SessionValidity();
          }
        }

        if (ping === 'unauthorized') {
          console.warn(
            '[useSessionPolling] session invalid after refresh attempt — logging out',
          );
          clearAllV2LocalAuthStorage();
          window.dispatchEvent(new CustomEvent('mediloop-auth-logout'));
        }
      } catch (error) {
        console.error('Error in session polling:', error);
      }
    }, 60_000);

    return () => {
      if (sessionPollingRef.current) {
        window.clearInterval(sessionPollingRef.current);
        sessionPollingRef.current = null;
      }
    };
  }, []);
};
