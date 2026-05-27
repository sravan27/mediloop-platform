import React, { createContext, useContext, useEffect } from "react";
import { useFirebaseNotifications } from "@/hooks/useFirebaseNotifications";
import { useAuth } from "@/hooks/auth/useAuth";
import type { FcmSetupError } from "@/lib/firebase";

type FirebaseNotificationContextType = {
  fcmToken: string | null;
  notificationPermissionGranted: boolean;
  loading: boolean;
  permissionState: "unsupported" | "denied" | "granted" | "default";
  fcmSetupError: FcmSetupError | null;
  initializeNotifications: () => Promise<void>;
  refreshPermissionState: () => void;
};

const FirebaseNotificationContext = createContext<
  FirebaseNotificationContextType | undefined
>(undefined);

export const FirebaseNotificationProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const {
    fcmToken,
    notificationPermissionGranted,
    loading,
    permissionState,
    fcmSetupError,
    initializeNotifications,
    refreshPermissionState,
  } = useFirebaseNotifications();
  const { isAuthenticated } = useAuth();

  // Auto-prompt once after login when permission is still "default"
  useEffect(() => {
    if (!isAuthenticated) return;
    if (notificationPermissionGranted || fcmToken) return;
    if (permissionState === "unsupported" || permissionState === "denied") {
      return;
    }

    const timer = setTimeout(() => {
      void initializeNotifications();
    }, 1500);

    return () => clearTimeout(timer);
  }, [
    isAuthenticated,
    fcmToken,
    notificationPermissionGranted,
    permissionState,
    initializeNotifications,
  ]);

  return (
    <FirebaseNotificationContext.Provider
      value={{
        fcmToken,
        notificationPermissionGranted,
        loading,
        permissionState,
        fcmSetupError,
        initializeNotifications,
        refreshPermissionState,
      }}
    >
      {children}
    </FirebaseNotificationContext.Provider>
  );
};

export const useFirebaseNotificationContext = () => {
  const context = useContext(FirebaseNotificationContext);
  if (context === undefined) {
    throw new Error(
      "useFirebaseNotificationContext must be used within a FirebaseNotificationProvider",
    );
  }
  return context;
};
