/**
 * Activity feed API — Neon `public.activities` (replaces Supabase REST + RPC).
 *
 * Rows are scoped to the JWT user. Same shape as `GET /api/clinical/doctor-home`
 * activity mapping so dashboard + standalone activity pages stay consistent.
 */
import { Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";

const router = new Router();

type JwtUser = { id?: string };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function userId(ctx: { state: { user?: unknown } }): string | null {
  const id = (ctx.state.user as JwtUser)?.id;
  return id && typeof id === "string" ? id : null;
}

function unauthorized(ctx: { response: { status: number; body: unknown } }) {
  ctx.response.status = 401;
  ctx.response.body = { error: "Unauthorized" };
}

function parseUuidParam(id: string): string | null {
  const t = id.trim();
  return UUID_RE.test(t) ? t : null;
}

let ensureSchemaPromise: Promise<void> | null = null;

async function ensurePublicActivitiesSchema(): Promise<void> {
  if (!ensureSchemaPromise) {
    ensureSchemaPromise = (async () => {
      await postgresService.query(`
        CREATE TABLE IF NOT EXISTS public.activities (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
          type TEXT NOT NULL DEFAULT 'system_alert',
          title TEXT NOT NULL DEFAULT '',
          description TEXT,
          meta JSONB,
          read BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `);
      await postgresService.query(`
        CREATE INDEX IF NOT EXISTS activities_user_created_idx
        ON public.activities (user_id, created_at DESC)
      `);
    })().catch((e) => {
      ensureSchemaPromise = null;
      throw e;
    });
  }
  await ensureSchemaPromise;
}

function mapActivityRow(row: Record<string, unknown>): Record<string, unknown> {
  let metaObj: Record<string, unknown> = {};
  const rawMeta = row.meta;
  if (rawMeta != null && typeof rawMeta === "object" && !Array.isArray(rawMeta)) {
    metaObj = rawMeta as Record<string, unknown>;
  } else if (typeof rawMeta === "string") {
    try {
      const parsed = JSON.parse(rawMeta) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        metaObj = parsed as Record<string, unknown>;
      }
    } catch {
      /* ignore */
    }
  }
  const ts = row.created_at ?? row.timestamp;
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    type: String(row.type ?? "system_alert"),
    title: String(row.title ?? ""),
    description: (row.description as string) ?? "",
    timestamp: ts
      ? new Date(ts as string).toISOString()
      : new Date().toISOString(),
    read: Boolean(row.read),
    metadata: metaObj,
  };
}

/**
 * GET /api/me/activities?limit=20&offset=0
 */
router.get("/api/me/activities", async (ctx) => {
  const uid = userId(ctx);
  if (!uid) {
    unauthorized(ctx);
    return;
  }

  const limRaw = ctx.request.url.searchParams.get("limit");
  const offRaw = ctx.request.url.searchParams.get("offset");
  const limit = Math.min(
    Math.max(parseInt(limRaw ?? "20", 10) || 20, 1),
    100,
  );
  const offset = Math.max(parseInt(offRaw ?? "0", 10) || 0, 0);

  try {
    await ensurePublicActivitiesSchema();
    const res = await postgresService.query(
      `SELECT a.id, a.user_id, a.type, a.title, a.description,
              a.created_at, a.read, a.meta
       FROM public.activities a
       WHERE a.user_id = $1::uuid
       ORDER BY a.created_at DESC
       LIMIT $2::int OFFSET $3::int`,
      [uid, limit, offset],
    );
    const rows = res.rows as Record<string, unknown>[];
    const activities = rows.map((r) => mapActivityRow(r));
    const has_more = rows.length === limit;

    ctx.response.body = { activities, has_more };
  } catch (e) {
    console.error("[me/activities] GET error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load activities" };
  }
});

/**
 * PATCH /api/me/activities/:activityId
 * Body: `{ "read": true }`
 */
router.patch("/api/me/activities/:activityId", async (ctx) => {
  const uid = userId(ctx);
  if (!uid) {
    unauthorized(ctx);
    return;
  }
  const aid = parseUuidParam(ctx.params.activityId ?? "");
  if (!aid) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid activity id" };
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await ctx.request.body({ type: "json" }).value as Record<
      string,
      unknown
    >;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON" };
    return;
  }

  if (body.read !== true) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Only read: true is supported" };
    return;
  }

  try {
    await ensurePublicActivitiesSchema();
    const upd = await postgresService.query(
      `UPDATE public.activities
       SET read = true, updated_at = now()
       WHERE id = $1::uuid AND user_id = $2::uuid
       RETURNING id, user_id, type, title, description, created_at, read, meta`,
      [aid, uid],
    );
    if (!upd.rows.length) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Activity not found" };
      return;
    }
    ctx.response.body = {
      activity: mapActivityRow(upd.rows[0] as Record<string, unknown>),
    };
  } catch (e) {
    console.error("[me/activities] PATCH error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to update activity" };
  }
});

/**
 * POST /api/me/activities/read-all
 */
router.post("/api/me/activities/read-all", async (ctx) => {
  const uid = userId(ctx);
  if (!uid) {
    unauthorized(ctx);
    return;
  }

  try {
    await ensurePublicActivitiesSchema();
    await postgresService.query(
      `UPDATE public.activities
       SET read = true, updated_at = now()
       WHERE user_id = $1::uuid AND read = false`,
      [uid],
    );
    ctx.response.body = { ok: true };
  } catch (e) {
    console.error("[me/activities] read-all error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to mark activities read" };
  }
});

export const meActivitiesRoutes = router;
