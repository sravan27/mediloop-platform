/**
 * Public discovery helpers (Neon + env) — no Supabase.
 * Mounted before auth middleware.
 */
import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";

export const publicDiscoverRouter = new Router();

/** GET /api/public/mapbox-token — pk. token from server env (optional). */
publicDiscoverRouter.get("/api/public/mapbox-token", (ctx: Context) => {
  ctx.response.type = "json";
  const token = (Deno.env.get("MAPBOX_ACCESS_TOKEN") || "").trim();
  ctx.response.body = { token: token || null };
});

/** GET /api/public/doctor-directory — registered doctors for find-doctor UI (safe fields only). */
publicDiscoverRouter.get("/api/public/doctor-directory", async (ctx: Context) => {
  ctx.response.type = "json";
  try {
    let result = await postgresService.query(
      `SELECT u.id::text AS id,
              u.full_name,
              u.email,
              dm.city,
              NULL::text AS license_number
         FROM auth.users u
         LEFT JOIN public.doctor_metadata dm ON dm.doctor_id = u.id
         WHERE LOWER(TRIM(COALESCE(u.role::text, ''))) = 'doctor'
           AND COALESCE(u.status::text, 'active') <> 'deleted'
         ORDER BY u.full_name ASC NULLS LAST
         LIMIT 500`,
    );
    ctx.response.body = { doctors: result.rows };
  } catch (e1) {
    console.warn("[public] doctor-directory primary query failed, trying fallback:", e1);
    try {
      const result = await postgresService.query(
        `SELECT u.id::text AS id,
                u.full_name,
                u.email,
                NULL::text AS city,
                NULL::text AS license_number
           FROM auth.users u
           WHERE LOWER(TRIM(COALESCE(u.role::text, ''))) = 'doctor'
           ORDER BY u.full_name ASC NULLS LAST
           LIMIT 500`,
      );
      ctx.response.body = { doctors: result.rows };
    } catch (e2) {
      console.error("[public] doctor-directory error:", e2);
      ctx.response.status = 500;
      ctx.response.body = {
        error: "Failed to load doctors",
        doctors: [] as unknown[],
      };
    }
  }
});
