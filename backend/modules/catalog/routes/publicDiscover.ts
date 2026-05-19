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

/** GET /api/public/doctor-directory — registered doctors for find-doctor UI (safe fields only).
 *
 * Returns enrichment columns from `public.doctor_metadata` (address / city /
 * postal_code / hours / logo_url) so the Find-a-GP page can display them next
 * to OSM-discovered doctors. This used to be a per-doctor Supabase call from
 * the frontend; it's now a single LEFT JOIN. The fallback query below covers
 * databases where `doctor_metadata` columns or `auth.users.status` don't yet
 * exist (older migrations).
 */
publicDiscoverRouter.get("/api/public/doctor-directory", async (ctx: Context) => {
  ctx.response.type = "json";
  try {
    const result = await postgresService.query(
      `SELECT u.id::text AS id,
              u.full_name,
              u.email,
              dm.city,
              dm.address,
              dm.postal_code,
              dm.hours,
              dm.logo_url,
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
                NULL::text AS address,
                NULL::text AS postal_code,
                NULL::text AS hours,
                NULL::text AS logo_url,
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

/** GET /api/public/pharmacy-directory — registered pharmacy tenants for find-pharmacy UI. */
publicDiscoverRouter.get("/api/public/pharmacy-directory", async (ctx: Context) => {
  ctx.response.type = "json";
  try {
    const result = await postgresService.query(
      `SELECT t.id::text AS id,
              t.name AS display_name,
              t.visit_address_line AS address,
              NULL::text AS city,
              NULL::text AS postal_code,
              NULL::text AS phone,
              NULL::text AS hours,
              NULL::text AS email,
              t.visit_lat,
              t.visit_lng
         FROM public.tenants t
        WHERE t.tenant_type = 'pharmacy'
          AND COALESCE(t.is_active, true) = true
        ORDER BY t.name ASC NULLS LAST
        LIMIT 500`,
    );
    ctx.response.body = { pharmacies: result.rows };
  } catch (err) {
    console.error("[public] pharmacy-directory error:", err);
    ctx.response.status = 500;
    ctx.response.body = {
      error: "Failed to load pharmacies",
      pharmacies: [] as unknown[],
    };
  }
});
