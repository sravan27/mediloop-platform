import { initializeApp } from "firebase/app";
import {
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload,
  type Messaging,
} from "firebase/messaging";

const FIREBASE_SW_PATH = "/firebase-messaging-sw.js";
const SW_ACTIVATION_TIMEOUT_MS = 15_000;

const firebaseConfig = {
  apiKey: "AIzaSyC-0lCh14I22Fc2AFfWhyy6qPGU7vmDk5c",
  authDomain: "mediloop-6b3d3.firebaseapp.com",
  projectId: "mediloop-6b3d3",
  storageBucket: "mediloop-6b3d3.firebasestorage.app",
  messagingSenderId: "1092279546397",
  appId: "1:1092279546397:web:0a2f285ef6c941d77a8cf4",
  measurementId: "G-43SY8P58FS",
};

const VAPID_KEY =
  "BLCaFclmh-2Cegf7Qc4XM9ZbL1cf9_73VKJUDsKRpGbAD3gObsp7uLLxNlN6PdEUgz9KpFaI31L3Go6JWdRgXkU";

const app = initializeApp(firebaseConfig);

let messaging: Messaging | null = null;
let messagingInitPromise: Promise<Messaging | null> | null = null;

export type FcmSetupError =
  | "unsupported"
  | "permission-denied"
  | "no-service-worker"
  | "brave-push-blocked"
  | "unknown";

export type FcmSetupResult = {
  token: string | null;
  error?: FcmSetupError;
};

export function canUseBrowserNotifications(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    window === window.top
  );
}

export function getNotificationPermissionState():
  | "unsupported"
  | "denied"
  | "granted"
  | "default" {
  if (!canUseBrowserNotifications()) return "unsupported";
  return Notification.permission;
}

function isFirebaseMessagingWorker(
  worker: ServiceWorker | null | undefined,
): boolean {
  return Boolean(worker?.scriptURL.includes("firebase-messaging-sw"));
}

function isBraveBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /brave/i.test(navigator.userAgent);
}

function classifyFcmError(error: unknown): FcmSetupError {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";

  if (/no active service worker/i.test(message)) {
    return "no-service-worker";
  }

  if (/push service error/i.test(message) && isBraveBrowser()) {
    return "brave-push-blocked";
  }

  if (/push service error/i.test(message)) {
    return "brave-push-blocked";
  }

  return "unknown";
}

/** Wait until registration has an active worker controlling push. */
async function waitForActiveServiceWorker(
  registration: ServiceWorkerRegistration,
): Promise<ServiceWorkerRegistration> {
  if (registration.active && isFirebaseMessagingWorker(registration.active)) {
    return registration;
  }

  const candidate =
    registration.installing ?? registration.waiting ?? registration.active;

  if (!candidate) {
    await navigator.serviceWorker.ready;
    if (registration.active) return registration;
    throw new Error("Service worker registration has no worker instance");
  }

  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      reject(new Error("Service worker activation timed out"));
    }, SW_ACTIVATION_TIMEOUT_MS);

    const finish = () => {
      window.clearTimeout(timeout);
      resolve();
    };

    if (candidate.state === "activated") {
      finish();
      return;
    }

    candidate.addEventListener("statechange", () => {
      if (candidate.state === "activated") finish();
      if (candidate.state === "redundant") {
        window.clearTimeout(timeout);
        reject(new Error("Service worker became redundant"));
      }
    });
  });

  await navigator.serviceWorker.ready;

  if (!registration.active) {
    throw new Error("Service worker is not active after activation");
  }

  return registration;
}

/** Register FCM service worker (required for getToken on web). */
export async function registerMessagingServiceWorker(): Promise<
  ServiceWorkerRegistration | null
> {
  if (!("serviceWorker" in navigator)) return null;

  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    for (const reg of registrations) {
      const script =
        reg.active?.scriptURL ??
        reg.installing?.scriptURL ??
        reg.waiting?.scriptURL ??
        "";
      if (
        script &&
        !script.includes("firebase-messaging-sw") &&
        reg.scope === `${window.location.origin}/`
      ) {
        console.warn(
          "Unregistering non-FCM service worker that may block push:",
          script,
        );
        await reg.unregister();
      }
    }

    let registration = await navigator.serviceWorker.getRegistration("/");

    if (!registration || !isFirebaseMessagingWorker(registration.active)) {
      registration = await navigator.serviceWorker.register(FIREBASE_SW_PATH, {
        scope: "/",
      });
    }

    registration = await waitForActiveServiceWorker(registration);
    return registration;
  } catch (error) {
    console.warn("FCM service worker registration failed:", error);
    return null;
  }
}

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

/**
 * Request notification permission and obtain FCM token.
 * Call from a user click when possible — browsers are more reliable with a gesture.
 */
export async function requestNotificationPermission(): Promise<FcmSetupResult> {
  if (!canUseBrowserNotifications()) {
    return { token: null, error: "unsupported" };
  }

  if (Notification.permission === "denied") {
    return { token: null, error: "permission-denied" };
  }

  // Register and activate SW before permission — avoids PushManager race.
  const swReg = await registerMessagingServiceWorker();
  if (!swReg?.active) {
    return { token: null, error: "no-service-worker" };
  }

  const msg = await getFirebaseMessaging();
  if (!msg) {
    return { token: null, error: "unsupported" };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }

  if (permission !== "granted") {
    return { token: null, error: "permission-denied" };
  }

  try {
    const currentToken = await getToken(msg, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: swReg,
    });

    if (currentToken) {
      console.log("FCM token obtained");
      return { token: currentToken };
    }

    return { token: null, error: "unknown" };
  } catch (error) {
    const code = classifyFcmError(error);
    console.warn("getToken failed:", error);
    return { token: null, error: code };
  }
}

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
      console.warn("Error setting up message listener:", error);
    }
  });

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
};

export { app };
