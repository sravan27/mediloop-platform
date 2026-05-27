import { useEffect, useState, useCallback, useRef } from "react";
import {
  canUseBrowserNotifications,
  getNotificationPermissionState,
  requestNotificationPermission,
  setupMessageListener,
  type FcmSetupError,
} from "@/lib/firebase";
import { toast } from "@/hooks/use-toast";

function syncStoredTokenWithPermission(): void {
  if (typeof window === "undefined") return;
  const permission = Notification.permission;
  if (permission !== "granted") {
    localStorage.removeItem("fcm_token");
  }
}

export function useFirebaseNotifications() {
  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const [notificationPermissionGranted, setNotificationPermissionGranted] =
    useState(false);
  const [loading, setLoading] = useState(false);
  const [fcmSetupError, setFcmSetupError] = useState<FcmSetupError | null>(
    null,
  );
  const [permissionState, setPermissionState] = useState<
    ReturnType<typeof getNotificationPermissionState>
  >(() => getNotificationPermissionState());

  const messageListenerCleanup = useRef<(() => void) | null>(null);

  const refreshPermissionState = useCallback(() => {
    setPermissionState(getNotificationPermissionState());
  }, []);

  const initializeNotifications = useCallback(async () => {
    if (!canUseBrowserNotifications()) {
      refreshPermissionState();
      return;
    }

    syncStoredTokenWithPermission();
    setLoading(true);
    setFcmSetupError(null);

    try {
      const storedToken = localStorage.getItem("fcm_token");
      if (storedToken && Notification.permission === "granted") {
        setFcmToken(storedToken);
        setNotificationPermissionGranted(true);
        refreshPermissionState();
        return;
      }

      const result = await requestNotificationPermission();
      refreshPermissionState();

      if (result.token) {
        localStorage.setItem("fcm_token", result.token);
        setFcmToken(result.token);
        setNotificationPermissionGranted(true);
        setFcmSetupError(null);
      } else {
        setFcmSetupError(result.error ?? "unknown");
        if (Notification.permission === "denied") {
          setNotificationPermissionGranted(false);
          setFcmToken(null);
        }
      }
    } catch (error) {
      console.warn("Error initializing notifications:", error);
      setFcmSetupError("unknown");
      refreshPermissionState();
    } finally {
      setLoading(false);
    }
  }, [refreshPermissionState]);

  useEffect(() => {
    syncStoredTokenWithPermission();
    refreshPermissionState();

    const storedToken = localStorage.getItem("fcm_token");
    if (storedToken && Notification.permission === "granted") {
      setFcmToken(storedToken);
      setNotificationPermissionGranted(true);
    }
  }, [refreshPermissionState]);

  useEffect(() => {
    if (!notificationPermissionGranted) return;

    messageListenerCleanup.current?.();
    messageListenerCleanup.current = setupMessageListener((payload) => {
      toast({
        title: payload.notification?.title || "New Notification",
        description: payload.notification?.body,
        variant: "default",
      });
    });

    return () => {
      messageListenerCleanup.current?.();
      messageListenerCleanup.current = null;
    };
  }, [notificationPermissionGranted]);

  return {
    fcmToken,
    notificationPermissionGranted,
    loading,
    permissionState,
    fcmSetupError,
    initializeNotifications,
    refreshPermissionState,
  };
}
