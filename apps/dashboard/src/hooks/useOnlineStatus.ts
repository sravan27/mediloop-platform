import { useEffect, useState } from "react";

const POLL_MS = 4000;

function readNavigatorOnline(): boolean {
  return typeof navigator !== "undefined" ? navigator.onLine : true;
}

/**
 * Live browser online/offline flag (navigator.onLine + window online/offline events).
 * Polls periodically and on focus/visibility — some Chromium builds (incl. Brave) skip events when toggling Wi‑Fi.
 * Does not guarantee the API is reachable — use with fetch error classification.
 */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => readNavigatorOnline());

  useEffect(() => {
    const sync = () => setOnline(readNavigatorOnline());

    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    const poll = window.setInterval(sync, POLL_MS);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
      window.clearInterval(poll);
    };
  }, []);

  return online;
}
