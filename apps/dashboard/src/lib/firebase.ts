import { initializeApp } from "firebase/app";
import {
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload,
  type Messaging,
} from "firebase/messaging";

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyC-0lCh14I22Fc2AFfWhyy6qPGU7vmDk5c",
  authDomain: "mediloop-6b3d3.firebaseapp.com",
  projectId: "mediloop-6b3d3",
  storageBucket: "mediloop-6b3d3.firebasestorage.app",
  messagingSenderId: "1092279546397",
  appId: "1:1092279546397:web:0a2f285ef6c941d77a8cf4",
  measurementId: "G-43SY8P58FS",
};

const app = initializeApp(firebaseConfig);

let messaging: Messaging | null = null;
let messagingInitPromise: Promise<Messaging | null> | null = null;

function canUseBrowserNotifications(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    window === window.top
  );
}

/** Lazy-init messaging (Firebase 11+ recommends isSupported before getMessaging). */
export async function getFirebaseMessaging(): Promise<Messaging | null> {
  if (messaging) return messaging;
  if (messagingInitPromise) return messagingInitPromise;

  messagingInitPromise = (async () => {
    if (!canUseBrowserNotifications()) return null;
    try {
      const supported = await isSupported();
      if (!supported) {
        console.warn("Firebase Cloud Messaging is not supported in this browser");
        return null;
      }
      messaging = getMessaging(app);
      return messaging;
    } catch (error) {
      console.warn("Firebase messaging initialization skipped:", error);
      return null;
    }
  })();

  return messagingInitPromise;
}

export const requestNotificationPermission = async (): Promise<string | null> => {
  try {
    const msg = await getFirebaseMessaging();
    if (!msg) {
      console.warn("Firebase messaging not initialized or not supported");
      return null;
    }

    if (!canUseBrowserNotifications()) {
      console.warn("Not in valid context for notification permission request");
      return null;
    }

    if (Notification.permission === "denied") {
      console.warn("Notification permission is denied");
      return null;
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      console.warn("Notification permission denied.");
      return null;
    }

    const currentToken = await getToken(msg, {
      vapidKey:
        "BLCaFclmh-2Cegf7Qc4XM9ZbL1cf9_73VKJUDsKRpGbAD3gObsp7uLLxNlN6PdEUgz9KpFaI31L3Go6JWdRgXkU",
    });

    if (currentToken) {
      console.log("FCM token obtained");
      return currentToken;
    }

    console.warn("No registration token available.");
    return null;
  } catch (error) {
    console.warn("Error requesting notification permission (non-critical):", error);
    return null;
  }
};

export const setupMessageListener = (
  callback: (payload: MessagePayload) => void,
): (() => void) => {
  let cancelled = false;
  let unsubscribe: (() => void) | undefined;

  void getFirebaseMessaging().then((msg) => {
    if (cancelled || !msg || !canUseBrowserNotifications()) return;
    try {
      unsubscribe = onMessage(msg, (payload) => {
        callback(payload);
      });
    } catch (error) {
      console.warn("Error setting up message listener (non-critical):", error);
    }
  });

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
};

export { app };
