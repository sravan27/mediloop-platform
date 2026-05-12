import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { toast } from "@/components/ui/use-toast";
import { OfflineBanner } from "@/components/system/OfflineBanner";

const OnlineContext = createContext<boolean>(true);

export function useIsOnline(): boolean {
  return useContext(OnlineContext);
}

interface OnlineProviderProps {
  children: ReactNode;
}

/**
 * Tracks online/offline, shows a top banner when offline, and toasts on
 * transitions (offline + back online).
 */
export function OnlineProvider({ children }: OnlineProviderProps) {
  const isOnline = useOnlineStatus();
  const prevOnline = useRef<boolean | null>(null);

  useEffect(() => {
    if (prevOnline.current === null) {
      prevOnline.current = isOnline;
      return;
    }

    const wasOnline = prevOnline.current;
    if (wasOnline && !isOnline) {
      toast({
        variant: "destructive",
        title: "You're offline",
        description:
          "Check your Wi‑Fi or cable connection, then try again.",
      });
    } else if (!wasOnline && isOnline) {
      toast({
        title: "Back online",
        description: "Your connection was restored.",
      });
    }

    prevOnline.current = isOnline;
  }, [isOnline]);

  return (
    <OnlineContext.Provider value={isOnline}>
      {!isOnline ? <OfflineBanner /> : null}
      {children}
    </OnlineContext.Provider>
  );
}
