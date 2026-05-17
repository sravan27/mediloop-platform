/**
 * Thin Mediloop Deno API client for patient prescription flows.
 * Uses the same bearer token as the dashboard (`mediloop_access_token`).
 */

export const MEDILOOP_API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

export class MediloopApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "MediloopApiError";
  }
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    localStorage.getItem("mediloop_access_token") ||
    localStorage.getItem("auth_token") ||
    null
  );
}

export function buildAuthHeaders(
  baseHeaders?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = { ...(baseHeaders ?? {}) };
  const token = getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function mediloopFetchJson<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${MEDILOOP_API_BASE}${path}`, {
    ...init,
    headers: buildAuthHeaders(
      init?.method && init.method !== "GET"
        ? {
            "Content-Type": "application/json",
            ...(init.headers as Record<string, string>),
          }
        : (init?.headers as Record<string, string>),
    ),
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const code = (data as { code?: string }).code ?? "request_failed";
    const message =
      (data as { error?: string }).error ?? res.statusText ?? "Request failed.";
    throw new MediloopApiError(res.status, code, message);
  }
  return data as T;
}
