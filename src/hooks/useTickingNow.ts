import { useEffect, useState } from "react";

const DEFAULT_MS = 30_000;

/**
 * Current time that advances periodically so join windows / “today” update without user interaction
 * (e.g. calendar left open across midnight).
 */
export function useTickingNow(intervalMs: number = DEFAULT_MS): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  return now;
}
