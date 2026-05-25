import { useEffect } from "react";
import { useSetRecoilState } from "recoil";
import { authState } from "@/store/auth/atoms";
import { useSessionManagement } from "@/hooks/auth/useSessionManagement";
import { useVisibilityChange } from "@/hooks/auth/useVisibilityChange";
import { useStorageEvents } from "@/hooks/auth/useStorageEvents";
import { useSessionPolling } from "@/hooks/auth/useSessionPolling";
import { SessionRefreshBridge } from "@/providers/SessionRefreshBridge";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";
import {
  hasV2SessionStorage,
  readBootstrapProfileFromV2Storage,
} from "@/lib/auth/bootstrapV2Profile";

const AUTH_INIT_WATCHDOG_MS = 20_000;
/**
 * Hard cap on `hydrateV2FromStorage` so a hung profile fetch never traps the
 * dashboard. We only need this many seconds because the bootstrap profile is
 * already in Recoil — if hydration doesn't beat the timer, we keep bootstrap
 * and let the next user action (or the 15s session-poll tick) re-validate.
 */
const HYDRATE_DEADLINE_MS = 8_000;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T | "timeout"> {
  return new Promise<T | "timeout">((resolve) => {
    const tid = window.setTimeout(() => {
      console.warn(`[AuthProvider] ${label} timed out after ${ms}ms — keeping bootstrap state`);
      resolve("timeout");
    }, ms);
    p.then((v) => {
      window.clearTimeout(tid);
      resolve(v);
    }).catch((err) => {
      window.clearTimeout(tid);
      console.warn(`[AuthProvider] ${label} threw — keeping bootstrap state`, err);
      resolve("timeout");
    });
  });
}

/**
 * Boots Neon JWT auth only — no Supabase client calls (avoids DNS spam and
 * hangs against retired Supabase projects).
 */
export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const setAuth = useSetRecoilState(authState);
  const { hydrateV2FromStorage } = useSessionManagement();
  const { handleVisibilityChange } = useVisibilityChange();
  const { handleStorageChange, handleTokenUpdate } = useStorageEvents();
  useSessionPolling();

  useEffect(() => {
    let mounted = true;

    const initializeAuth = async () => {
      const watchdog = window.setTimeout(() => {
        if (!mounted) return;
        setAuth((prev) =>
          prev.isLoading ? { ...prev, isLoading: false } : prev,
        );
        console.error(
          "[AuthProvider] Auth init watchdog: forced isLoading false after stall",
        );
      }, AUTH_INIT_WATCHDOG_MS);

      const clearWatchdog = () => window.clearTimeout(watchdog);

      try {
        console.debug("[AuthProvider] Starting auth initialization (Neon JWT)");

        if (hasV2SessionStorage()) {
          const v2Uid =
            localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID) ?? "";
          const boot = readBootstrapProfileFromV2Storage(v2Uid);
          if (boot) {
            setAuth({ ...boot, isLoading: false });
          } else {
            setAuth((prev) => ({ ...prev, isLoading: true }));
          }
        } else {
          setAuth((prev) => ({ ...prev, isLoading: true }));
        }

        const v2Hydrated = await withTimeout(
          hydrateV2FromStorage(),
          HYDRATE_DEADLINE_MS,
          "hydrateV2FromStorage",
        );
        if (!mounted) return;
        if (v2Hydrated === true) {
          console.debug(
            "[AuthProvider] Session restored from V2 JWT (backend profile loaded)",
          );
          clearWatchdog();
          return;
        }
        if (v2Hydrated === "timeout") {
          // Bootstrap profile is already in Recoil with isLoading:false. The
          // session-poll tick (every 15s) will retry the profile fetch later.
          console.warn(
            "[AuthProvider] hydrateV2FromStorage timed out — staying on bootstrap profile",
          );
          clearWatchdog();
          return;
        }

        if (hasV2SessionStorage()) {
          const v2Uid =
            localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID) ?? "";
          const boot = readBootstrapProfileFromV2Storage(v2Uid);
          if (boot && mounted) {
            setAuth({ ...boot, isLoading: false });
            console.warn(
              "[AuthProvider] V2 tokens present; applied local user bootstrap",
            );
            clearWatchdog();
            return;
          }
        }

        setAuth({
          user: null,
          profile: null,
          permissions: [],
          isLoading: false,
        });
      } catch (error) {
        console.error("[AuthProvider] Error during auth initialization:", error);
        if (mounted) {
          setAuth({
            user: null,
            profile: null,
            permissions: [],
            isLoading: false,
          });
        }
      } finally {
        clearWatchdog();
      }
    };

    void initializeAuth();

    return () => {
      mounted = false;
    };
  }, [hydrateV2FromStorage, setAuth]);

  /** Cross-tab storage + custom token events (same-tab login refresh). */
  useEffect(() => {
    const onStorage = (e: StorageEvent) => handleStorageChange(e);
    const onToken = (e: Event) => handleTokenUpdate(e);
    const onVis = () => {
      void handleVisibilityChange();
    };
    const onForceLogout = () => {
      setAuth({
        user: null,
        profile: null,
        permissions: [],
        isLoading: false,
      });
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener(
      "mediloop-token-update",
      onToken as EventListener,
    );
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("mediloop-auth-logout", onForceLogout);

    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(
        "mediloop-token-update",
        onToken as EventListener,
      );
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("mediloop-auth-logout", onForceLogout);
    };
  }, [handleStorageChange, handleTokenUpdate, handleVisibilityChange, setAuth]);

  return (
    <>
      <SessionRefreshBridge />
      {children}
    </>
  );
};
