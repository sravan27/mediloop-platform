import { useState, useEffect, useRef } from "react";
import { Bell, BellRing } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/auth/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import NotificationTabs from "./notifications/NotificationTabs";
import { useNavigate } from "react-router-dom";
import { useFirebaseNotificationContext } from "@/providers/FirebaseNotificationProvider";
import { registerFCMToken } from "@/utils/firebaseNotificationUtils";
import type { Notification } from "@/types/notifications";
import { cn } from "@/lib/utils";
import { chatAppHeaderIconButtonClass } from "@/lib/chatAppChrome";
import {
  isOrderPaymentNotification,
  orderIdFromNotificationMeta,
} from "@/lib/notifications/notificationInbox";

const NotificationBell = () => {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const { isAuthenticated, user, userRole, isPharmacist } = useAuth();
  const {
    notifications,
    unreadCount,
    isLoading,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    setupRealtimeSubscription,
  } = useNotifications();

  const {
    fcmToken,
    notificationPermissionGranted,
    loading: fcmLoading,
    permissionState,
    fcmSetupError,
    initializeNotifications,
  } = useFirebaseNotificationContext();

  const showEnablePushBanner =
    permissionState === "default" ||
    (permissionState === "granted" && !fcmToken);

  const fcmTokenRegistered = useRef(false);
  const subscriptionCleanup = useRef<(() => void) | null>(null);
  const tokenRegTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * Initial load + WS: must tolerate React Strict Mode (effect re-run clears the
   * prior timeout). Do not gate on a sticky "initialized" ref set before the timeout fires.
   */
  useEffect(() => {
    let cancelled = false;

    if (!isAuthenticated || !user?.id) {
      fcmTokenRegistered.current = false;
      if (subscriptionCleanup.current) {
        subscriptionCleanup.current();
        subscriptionCleanup.current = null;
      }
      return;
    }

    const t = setTimeout(() => {
      if (cancelled) return;
      void (async () => {
        try {
          await fetchNotifications();
          if (cancelled) return;
          subscriptionCleanup.current?.();
          subscriptionCleanup.current = setupRealtimeSubscription();
        } catch (err) {
          console.error("NotificationBell: initial fetch failed", err);
        }
      })();
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(t);
      if (subscriptionCleanup.current) {
        subscriptionCleanup.current();
        subscriptionCleanup.current = null;
      }
    };
  }, [isAuthenticated, user?.id, fetchNotifications, setupRealtimeSubscription]);

  // Register FCM token with backend when available - only once per token
  useEffect(() => {
    // Clear any pending token registration
    if (tokenRegTimeout.current) {
      clearTimeout(tokenRegTimeout.current);
      tokenRegTimeout.current = null;
    }
    
    if (isAuthenticated && user?.id && fcmToken && !fcmTokenRegistered.current) {
      fcmTokenRegistered.current = true;
      
      // Add delay to prevent race conditions
      tokenRegTimeout.current = setTimeout(() => {
        // Register token with backend for targeted notifications
        registerFCMToken(user.id, fcmToken).then(success => {
          if (success) {
            console.log("FCM token registered with backend for targeted notifications");
          } else {
            fcmTokenRegistered.current = false; // Allow retry
          }
        }).catch(error => {
          console.error("Error registering FCM token:", error);
          fcmTokenRegistered.current = false; // Allow retry on next render
        });
      }, 1500);
    }
    
    // Reset registration flag when token changes or user logs out
    if (!fcmToken || !isAuthenticated) {
      fcmTokenRegistered.current = false;
      if (tokenRegTimeout.current) {
        clearTimeout(tokenRegTimeout.current);
        tokenRegTimeout.current = null;
      }
    }
    
    return () => {
      if (tokenRegTimeout.current) {
        clearTimeout(tokenRegTimeout.current);
        tokenRegTimeout.current = null;
      }
    };
  }, [isAuthenticated, user?.id, fcmToken]);

  const notificationsBasePath = () => {
    if (userRole === "pharmacist" || isPharmacist) {
      return "/dashboard?view=pharmacy&section=notifications";
    }
    if (userRole === "doctor") {
      return "/dashboard?section=notifications";
    }
    return "/dashboard?view=notifications";
  };

  const handleOpenNotification = (n: Notification) => {
    setIsOpen(false);
    const meta = n.meta ?? {};
    const clinicalConvId =
      typeof meta.conversation_id === "string"
        ? meta.conversation_id.trim()
        : "";
    const isClinicalDm =
      n.type === "clinical_direct_message" ||
      meta.type === "clinical_direct_message";

    if (isClinicalDm && clinicalConvId.length > 0) {
      let path: string;
      if (userRole === "pharmacist" || isPharmacist) {
        path = `/dashboard?view=pharmacy&section=messages&conversationId=${encodeURIComponent(clinicalConvId)}`;
      } else if (userRole === "doctor") {
        path = `/dashboard?section=messages&conversationId=${encodeURIComponent(clinicalConvId)}`;
      } else {
        path = `/dashboard?view=messages&conversationId=${encodeURIComponent(clinicalConvId)}`;
      }
      navigate(path, { state: { preserveAuth: true, keepSidebar: true } });
      return;
    }

    if (
      isOrderPaymentNotification(n.type, meta) &&
      (userRole === "patient" || userRole == null)
    ) {
      const orderId = orderIdFromNotificationMeta(meta);
      if (orderId) {
        navigate(`/orders/${orderId}/status`, {
          state: { preserveAuth: true, keepSidebar: true },
        });
        return;
      }
    }

    const base = notificationsBasePath();
    const sep = base.includes("?") ? "&" : "?";
    navigate(`${base}${sep}notificationId=${encodeURIComponent(n.id)}`, {
      state: { preserveAuth: true, keepSidebar: true },
    });
  };

  // Navigate to notifications view
  const handleViewAllClick = () => {
    setIsOpen(false);
    navigate(notificationsBasePath(), {
      state: { preserveAuth: true, keepSidebar: true },
    });
  };

  const handlePopoverOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open && isAuthenticated && user?.id) {
      void fetchNotifications();
    }
  };

  return (
    <Popover open={isOpen} onOpenChange={handlePopoverOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(chatAppHeaderIconButtonClass, "relative text-slate-700 hover:bg-slate-50")}
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute right-2 top-1 grid h-5 w-5 place-items-center rounded-full bg-red-500 text-xs font-bold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="z-[9999] w-[min(100vw-1rem,540px)] max-w-[540px] overflow-hidden p-0"
      >
        {showEnablePushBanner ? (
          <div className="border-b bg-slate-50 px-3 py-2.5">
            <p className="text-xs text-slate-600">
              Enable browser notifications to get alerts when you are not on this tab.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-2 w-full gap-2"
              disabled={fcmLoading}
              onClick={() => void initializeNotifications()}
            >
              <BellRing className="h-4 w-4" />
              {fcmLoading ? "Enabling…" : "Enable notifications"}
            </Button>
          </div>
        ) : null}
        {permissionState === "denied" ? (
          <div className="border-b bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Notifications are blocked for this site. In Brave: click the lock icon left of
            the address bar → Site settings → Notifications → Allow, then reload.
          </div>
        ) : null}
        {fcmSetupError === "brave-push-blocked" ? (
          <div className="border-b bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
            <p className="font-medium">Brave blocks push by default</p>
            <p className="mt-1">
              Open{" "}
              <code className="rounded bg-amber-100 px-1">brave://settings/privacy</code>{" "}
              and turn on <strong>Use Google services for push messaging</strong>, then
              reload this page and click Enable notifications again.
            </p>
          </div>
        ) : null}
        {fcmSetupError === "no-service-worker" ? (
          <div className="border-b bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Push service worker did not activate. In DevTools → Application → Service
            Workers, unregister old workers for this site, reload, and try again.
          </div>
        ) : null}
        <NotificationTabs
          notifications={notifications}
          unreadCount={unreadCount}
          isLoading={isLoading}
          onMarkRead={markAsRead}
          onMarkAllRead={markAllAsRead}
          onViewAll={handleViewAllClick}
          onOpenNotification={handleOpenNotification}
          onConsultationActionComplete={() => void fetchNotifications()}
          onRequestCloseSurroundingUi={() => setIsOpen(false)}
        />
      </PopoverContent>
    </Popover>
  );
};

export default NotificationBell;
