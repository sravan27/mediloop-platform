import { buildAuthHeaders } from "@/lib/activeContext";
import type { Activity } from "@/hooks/activity/types";

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

async function authHeaders(): Promise<HeadersInit> {
  return buildAuthHeaders({ "Content-Type": "application/json" });
}

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json().catch(() => ({}))) as T;
}

async function requireOk<T extends { error?: string }>(
  res: Response,
  data: T,
): Promise<T> {
  if (!res.ok) {
    throw new Error(data.error || res.statusText);
  }
  return data;
}

/** Raw row from GET /api/me/activities */
export interface MeActivityApiRow {
  id: string;
  user_id?: string;
  type: string;
  title: string;
  description?: string;
  timestamp: string;
  read: boolean;
  metadata?: Record<string, unknown>;
}

export function mapMeActivityRow(a: MeActivityApiRow): Activity {
  return {
    id: String(a.id),
    type: String(a.type ?? "system_alert"),
    title: String(a.title ?? ""),
    description: typeof a.description === "string" ? a.description : undefined,
    timestamp: a.timestamp ?? new Date().toISOString(),
    read: Boolean(a.read),
    metadata:
      a.metadata && typeof a.metadata === "object" && !Array.isArray(a.metadata)
        ? (a.metadata as Record<string, unknown>)
        : undefined,
    user_id: typeof a.user_id === "string" ? a.user_id : undefined,
  };
}

export async function fetchMeActivities(params: {
  limit?: number;
  offset?: number;
}): Promise<{ activities: Activity[]; has_more: boolean }> {
  const q = new URLSearchParams();
  if (params.limit != null) q.set("limit", String(params.limit));
  if (params.offset != null) q.set("offset", String(params.offset));
  const url = `${API_BASE}/api/me/activities${q.toString() ? `?${q}` : ""}`;
  const res = await fetch(url, { method: "GET", headers: await authHeaders() });
  const data = await parseJson<{
    activities?: MeActivityApiRow[];
    has_more?: boolean;
    error?: string;
  }>(res);
  await requireOk(res, data as { error?: string });
  const raw = data.activities ?? [];
  return {
    activities: raw.map(mapMeActivityRow),
    has_more: Boolean(data.has_more),
  };
}

export async function patchMeActivityRead(
  activityId: string,
): Promise<Activity> {
  const res = await fetch(
    `${API_BASE}/api/me/activities/${encodeURIComponent(activityId)}`,
    {
      method: "PATCH",
      headers: await authHeaders(),
      body: JSON.stringify({ read: true }),
    },
  );
  const data = await parseJson<{
    activity?: MeActivityApiRow;
    error?: string;
  }>(res);
  await requireOk(res, data as { error?: string });
  if (!data.activity) throw new Error("Missing activity in response");
  return mapMeActivityRow(data.activity);
}

export async function postMeActivitiesReadAll(): Promise<void> {
  const res = await fetch(`${API_BASE}/api/me/activities/read-all`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({}),
  });
  const data = await parseJson<{ ok?: boolean; error?: string }>(res);
  await requireOk(res, data as { error?: string });
}
