import { useState, useEffect, useRef } from "react";
import { Bell } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/auth/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import NotificationTabs from "./notifications/NotificationTabs";
import { useNavigate } from "react-router-dom";
import { useFirebaseNotificationContext } from "@/providers/FirebaseNotificationProvider";
import { registerFCMToken } from "@/utils/firebaseNotificationUtils";
import type { Notification } from "@/types/notifications";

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

  const { fcmToken } = useFirebaseNotificationContext();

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
        <button className="relative p-2 text-primary hover:text-primary/80 transition-colors">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute top-0 right-0 h-4 w-4 rounded-full bg-red-500 text-[10px] font-bold text-white flex items-center justify-center">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="z-[9999] w-[360px] overflow-hidden p-0"
      >
        <NotificationTabs
          notifications={notifications}
          unreadCount={unreadCount}
          isLoading={isLoading}
          onMarkRead={markAsRead}
          onMarkAllRead={markAllAsRead}
          onViewAll={handleViewAllClick}
          onOpenNotification={handleOpenNotification}
          onConsultationActionComplete={() => void fetchNotifications()}
        />
      </PopoverContent>
    </Popover>
  );
};

export default NotificationBell;
