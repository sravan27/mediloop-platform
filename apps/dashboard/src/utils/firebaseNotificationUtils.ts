import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";

interface FirebaseNotificationData {
  title: string;
  body: string;
  type?: string;
  userId?: string;
  data?: Record<string, unknown>;
}

/** Client-side stub — push delivery is handled by the Deno notification worker. */
export const sendFirebaseNotification = async (
  userId: string,
  notificationData: FirebaseNotificationData,
): Promise<boolean> => {
  console.log("sendFirebaseNotification (client stub):", userId, notificationData);
  return false;
};

export const registerFCMToken = async (
  userId: string,
  token: string,
): Promise<boolean> => {
  try {
    const res = await fetch(
      `${MEDILOOP_API_BASE}/api/notifications/register-token`,
      {
        method: "POST",
        headers: buildAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          userId,
          fcmToken: token,
          platform: "web",
        }),
      },
    );

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      success?: boolean;
    };

    if (!res.ok) {
      console.error("Error saving FCM token:", data.error || res.statusText);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Error registering FCM token:", error);
    return false;
  }
};

export const subscribeToFirebaseNotifications = async (
  userId: string,
  token: string,
): Promise<boolean> => registerFCMToken(userId, token);

export const unsubscribeFromFirebaseNotifications = async (
  userId: string,
  token?: string,
): Promise<boolean> => {
  if (!token) return false;

  try {
    const res = await fetch(
      `${MEDILOOP_API_BASE}/api/notifications/unregister-token`,
      {
        method: "POST",
        headers: buildAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ userId, fcmToken: token }),
      },
    );

    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      console.error("Error removing FCM token:", data.error || res.statusText);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Error unsubscribing from Firebase notifications:", error);
    return false;
  }
};
