
import { useState, useEffect, useCallback, useRef } from "react";
import type { Notification } from "@/types/notifications";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  fetchNotificationHistoryApi,
  markNotificationReadApi,
  type ApiNotificationRow,
  type NotificationInboxScope,
} from "@/services/notificationsApi";
import { getAccessToken, MEDILOOP_API_BASE } from "@/lib/activeContext";
import {
  mapApiRowToNotification,
  mergeNotificationHistoryById,
  resolveMarkInboxForNotification,
} from "@/lib/notifications/notificationInbox";
import { dispatchTeleconsultationScheduleChanged } from "@/lib/teleconsultationScheduleRefresh";

function apiWsBase(): string {
  return MEDILOOP_API_BASE.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:");
}

export interface NotificationHookReturn {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<boolean>;
  markAllAsRead: () => Promise<boolean>;
  setupRealtimeSubscription: () => (() => void) | null;
}

/** Optional `inbox` scopes fetch + mark-read to the same surface as the backend (e.g. professional_personal). */
export const useNotifications = (inbox?: NotificationInboxScope): NotificationHookReturn => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const { user, userRole } = useAuth();
  /** After first completed fetch, refetches (WS, polling) run silently — avoids replacing the list with spinners. */
  const initialFetchCompletedRef = useRef(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);

  useEffect(() => {
    initialFetchCompletedRef.current = false;
  }, [user?.id, userRole, inbox]);

  useEffect(() => {
    const count = notifications.filter((n) => !n.read).length;
    setUnreadCount(count);
  }, [notifications]);

  const fetchNotifications = useCallback(async () => {
    if (!user?.id) return;

    try {
      if (!initialFetchCompletedRef.current) {
        setIsLoading(true);
      }
      if (inbox !== undefined) {
        const rows = await fetchNotificationHistoryApi(user.id, 50, inbox);
        setNotifications(rows.map((r) => mapApiRowToNotification(r, user.id)));
        return;
      }
      const phFetch =
        userRole === "patient"
          ? fetchNotificationHistoryApi(user.id, 50, "personal_health").catch(
            (err) => {
              console.warn("[notifications] personal_health history failed", err);
              return [] as ApiNotificationRow[];
            },
          )
          : Promise.resolve([] as ApiNotificationRow[]);

      const [main, personal, phInbox] = await Promise.all([
        fetchNotificationHistoryApi(user.id, 50, undefined).catch((err) => {
          console.warn("[notifications] default inbox history failed", err);
          return [] as ApiNotificationRow[];
        }),
        fetchNotificationHistoryApi(user.id, 50, "professional_personal").catch(
          (err) => {
            console.warn(
              "[notifications] professional_personal history failed",
              err,
            );
            return [] as ApiNotificationRow[];
          },
        ),
        phFetch,
      ]);
      const merged = mergeNotificationHistoryById(
        mergeNotificationHistoryById(main, personal),
        phInbox,
      );
      setNotifications(merged.map((r) => mapApiRowToNotification(r, user.id)));
    } catch (error) {
      console.error("Error in fetchNotifications:", error);
      toast({
        title: "Error loading notifications",
        description: "Could not load your notifications",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
      initialFetchCompletedRef.current = true;
    }
  }, [user?.id, userRole, inbox]);

  const markAsRead = useCallback(
    async (id: string): Promise<boolean> => {
      const n = notifications.find((x) => x.id === id);
      const markInbox = resolveMarkInboxForNotification(n, inbox);
      try {
        await markNotificationReadApi(id, markInbox);
        setNotifications((prev) =>
          prev.map((row) => (row.id === id ? { ...row, read: true } : row)),
        );
        return true;
      } catch (error) {
        console.error("Error marking notification as read:", error);
        return false;
      }
    },
    [inbox, notifications],
  );

  const markAllAsRead = useCallback(async (): Promise<boolean> => {
    if (!user?.id) return false;

    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return false;

    try {
      await Promise.all(
        unread.map((row) =>
          markNotificationReadApi(
            row.id,
            resolveMarkInboxForNotification(row, inbox),
          ),
        ),
      );
      setNotifications((prev) => prev.map((row) => ({ ...row, read: true })));
      toast({ title: "All notifications marked as read", variant: "default" });
      return true;
    } catch (error) {
      console.error("Error marking all notifications as read:", error);
      toast({
        title: "Error",
        description: "Could not mark notifications as read",
        variant: "destructive",
      });
      return false;
    }
  }, [user?.id, notifications, inbox]);

  const mergeWsPayload = useCallback(
    (userId: string, raw: Record<string, unknown>) => {
      const id =
        typeof raw.id === "string"
          ? raw.id
          : typeof raw.notificationId === "string"
            ? raw.notificationId
            : crypto.randomUUID();
      const title = typeof raw.title === "string" ? raw.title : "Notification";
      const body = typeof raw.body === "string" ? raw.body : "";
      const data =
        raw.data != null && typeof raw.data === "object" && !Array.isArray(raw.data)
          ? (raw.data as Record<string, unknown>)
          : {};
      const n: Notification = {
        id,
        user_id: userId,
        type:
          typeof data.type === "string" && data.type.length > 0
            ? data.type
            : "general",
        title,
        message: body,
        read: false,
        created_at:
          typeof raw.sentAt === "string" ? raw.sentAt : new Date().toISOString(),
        meta: data,
      };
      const dtype =
        typeof data.type === "string" && data.type.length > 0 ? data.type : "";
      if (
        dtype === "consultation_reschedule_approved" ||
        dtype === "consultation_reschedule_denied"
      ) {
        const tcId =
          typeof data.teleconsultation_id === "string"
            ? data.teleconsultation_id.trim()
            : undefined;
        dispatchTeleconsultationScheduleChanged(tcId);
      }
      setNotifications((prev) => {
        if (prev.some((p) => p.id === n.id)) return prev;
        return [n, ...prev];
      });
      void fetchNotifications();
    },
    [fetchNotifications],
  );

  /** WebSocket to Deno + light polling fallback. */
  const setupRealtimeSubscription = useCallback((): (() => void) | null => {
    if (!user?.id) return null;

    if (pollRef.current) {
      clearInterval(pollRef.current);
    }
    pollRef.current = setInterval(() => {
      void fetchNotifications();
    }, 120_000);

    const connectWs = () => {
      if (inbox !== undefined) return;
      const token = getAccessToken();
      if (!token) return;

      const url = `${apiWsBase()}/ws/notifications?userId=${encodeURIComponent(
        user.id,
      )}&token=${encodeURIComponent(token)}`;
      try {
        const ws = new WebSocket(url);
        wsRef.current = ws;
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as {
              type?: string;
              payload?: Record<string, unknown>;
            };
            if (msg.type === "notification" && msg.payload) {
              mergeWsPayload(user.id, msg.payload);
            }
          } catch (e) {
            console.warn("[notifications] ws message parse error", e);
          }
        };
        ws.onerror = () => {
          console.warn("[notifications] WebSocket error");
        };
        ws.onclose = () => {
          wsRef.current = null;
          const attempt = ++reconnectAttemptRef.current;
          const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5));
          reconnectTimerRef.current = setTimeout(connectWs, delay);
        };
      } catch (e) {
        console.warn("[notifications] WebSocket connect failed", e);
      }
    };

    connectWs();

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      reconnectAttemptRef.current = 0;
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [user?.id, inbox, fetchNotifications, mergeWsPayload]);

  return {
    notifications,
    unreadCount,
    isLoading,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    setupRealtimeSubscription,
  };
};
