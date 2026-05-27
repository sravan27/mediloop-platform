
import { useCallback, useRef } from 'react';
import { useSessionManagement } from './useSessionManagement';
import { hasV2SessionStorage } from '@/lib/auth/bootstrapV2Profile';
import { wasSessionHydratedRecently } from '@/lib/auth/sessionHydration';
import { toast } from '@/components/ui/use-toast';

export const useVisibilityChange = () => {
  const { hydrateV2FromStorage } = useSessionManagement();
  const lastSessionCheckRef = useRef<number>(0);

  const handleVisibilityChange = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;

    const now = Date.now();
    if (now - lastSessionCheckRef.current < 30_000) {
      return;
    }
    lastSessionCheckRef.current = now;

    if (!hasV2SessionStorage()) {
      return;
    }

    if (wasSessionHydratedRecently()) {
      return;
    }

    try {
      const ok = await hydrateV2FromStorage();
      if (!ok) {
        toast({
          variant: 'destructive',
          title: 'Session expired',
          description: 'Please sign in again.',
        });
      }
    } catch (err) {
      console.error('Error during visibility change auth check:', err);
    }
  }, [hydrateV2FromStorage]);

  return { handleVisibilityChange };
};
