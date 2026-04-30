/**
 * Browser connectivity helpers for distinguishing “no network / can’t reach API”
 * from auth or validation errors.
 */

export class ConnectivityError extends Error {
  readonly code = "CONNECTIVITY" as const;

  constructor(
    message = "Check your internet connection and try again.",
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ConnectivityError";
  }
}

export function isConnectivityError(error: unknown): error is ConnectivityError {
  return error instanceof ConnectivityError;
}

/** True when the browser reports no network interface (best-effort). */
export function isNavigatorOffline(): boolean {
  if (typeof navigator === "undefined") return false;
  return !navigator.onLine;
}

export function assertNavigatorOnline(): void {
  if (isNavigatorOffline()) {
    throw new ConnectivityError(
      "You appear to be offline. Check your internet connection and try again.",
    );
  }
}

/** Gateway / upstream / timeout statuses where the client often cannot parse JSON. */
export function isUnreachableHttpStatus(status: number): boolean {
  return (
    status === 408 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    status === 522 ||
    status === 523 ||
    status === 524
  );
}

/**
 * True for typical `fetch` failures when the server is unreachable (not 4xx/5xx with a body).
 */
export function isLikelyConnectivityFailure(error: unknown): boolean {
  if (isConnectivityError(error)) return true;

  if (typeof AggregateError !== "undefined" && error instanceof AggregateError) {
    return error.errors.some((e) => isLikelyConnectivityFailure(e));
  }

  if (error instanceof TypeError) {
    const m = String(error.message).toLowerCase();
    if (
      m.includes("failed to fetch") ||
      m.includes("load failed") ||
      m.includes("networkerror") ||
      m.includes("fetch is aborted") ||
      m.includes("network error") ||
      m.includes("network request failed") ||
      m.includes("connection was lost") ||
      m.includes("could not connect") ||
      m.includes("couldn't connect") ||
      m.includes("could not establish connection") ||
      m.includes("connection refused") ||
      m.includes("econnrefused") ||
      m.includes("err_connection") ||
      m.includes("err_internet_disconnected") ||
      m.includes("err_name_not_resolved") ||
      m.includes("internet connection appears to be offline") ||
      m.includes("internet disconnected") ||
      m.includes("timed out") ||
      m.includes("timeout")
    ) {
      return true;
    }
  }

  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    if (error.name === "NetworkError" || error.name === "AbortError") {
      return true;
    }
  }

  if (error && typeof error === "object" && "message" in error) {
    const m = String((error as Error).message).toLowerCase();
    if (
      m.includes("networkerror") ||
      m.includes("failed to fetch") ||
      m.includes("network request failed") ||
      m.includes("connection was lost") ||
      m.includes("err_internet_disconnected") ||
      m.includes("err_connection_refused") ||
      m.includes("err_name_not_resolved")
    ) {
      return true;
    }
  }

  return false;
}

export function toConnectivityError(error: unknown): ConnectivityError {
  if (isConnectivityError(error)) return error;
  return new ConnectivityError(
    "Can't reach the server. Check your internet connection and try again.",
    error instanceof Error ? { cause: error } : undefined,
  );
}

/**
 * Built-in HTTPS probes used by major stacks (Chrome/Android connectivity check + neutral fallback).
 * We try each in order so one blocked host (extensions, regional DNS, corporate policy) does not
 * break detection across Safari, Firefox, Edge, Brave, etc.
 */
const BUILTIN_INTERNET_PROBE_URLS = [
  "https://connectivitycheck.gstatic.com/generate_204",
  "https://www.example.com/favicon.ico",
] as const;

const PROBE_TIMEOUT_MS = 4500;

function isInternetProbeDisabled(): boolean {
  return (
    typeof import.meta !== "undefined" &&
    import.meta.env?.VITE_INTERNET_PROBE === "false"
  );
}

function parseProbeUrlsFromEnv(): string[] | null {
  const raw =
    typeof import.meta !== "undefined" &&
    import.meta.env?.VITE_CONNECTIVITY_PROBE_URL;
  if (typeof raw !== "string" || !raw.trim()) return null;
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return parts.length > 0 ? parts : null;
}

/** Ordered list of probe URLs (built-ins and/or env). */
export function getInternetProbeUrls(): string[] {
  const fromEnv = parseProbeUrlsFromEnv();
  if (fromEnv) return fromEnv;
  return [...BUILTIN_INTERNET_PROBE_URLS];
}

/** First probe URL — handy for logging/tests. */
export function getInternetProbeUrl(): string {
  const urls = getInternetProbeUrls();
  return urls[0] ?? BUILTIN_INTERNET_PROBE_URLS[0];
}

/**
 * Confirms outbound internet works when `navigator.onLine` is wrong (common on Windows / Chromium).
 * Uses tiny cross-origin GETs (`no-cors`) so we only care that a request completes.
 *
 * Disable with `VITE_INTERNET_PROBE=false` (air-gapped dev, or strict corporate / Shields blocking probes).
 * Override list: `VITE_CONNECTIVITY_PROBE_URL` — one URL, or comma-separated (`https://a/x,https://b/y`).
 */
export async function assertInternetReachable(): Promise<void> {
  if (isInternetProbeDisabled()) return;

  const urls = getInternetProbeUrls();
  let lastFailure: unknown;

  for (const url of urls) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

    try {
      await fetch(url, {
        method: "GET",
        mode: "no-cors",
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return;
    } catch (e) {
      clearTimeout(timeoutId);
      lastFailure = e;
      if (isLikelyConnectivityFailure(e)) {
        continue;
      }
      throw e;
    }
  }

  throw new ConnectivityError(
    "Can't reach the internet. Check your connection and try again.",
    lastFailure instanceof Error ? { cause: lastFailure } : undefined,
  );
}
