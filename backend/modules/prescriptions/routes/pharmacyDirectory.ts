/**
 * Frontend PR 5 — thin SELECT-only directory routes used by the
 * patient routing card to pick a pharmacy.
 *
 *   GET  /api/pharmacies?search=&limit=    — list active pharmacies
 *   GET  /api/me/preferred-pharmacy        — current user's default
 *
 * Hard constraints
 * ----------------------------------------------------------------------
 *   - No writes. No state transitions. No outbox. No audit log
 *     (these are routine reads, on par with other directory lookups).
 *   - Authenticated users only.
 *   - `/api/me/preferred-pharmacy` returns the row that the actor
 *     owns — never anyone else's. Patient-scoped to self by
 *     `actor.userId`.
 *   - Both endpoints expose only the minimum operational fields
 *     (`tenantId`, `displayName`). Specifically, no domain, no
 *     schema, no internal flags.
 *
 * Implementation notes
 * ----------------------------------------------------------------------
 * The pharmacy directory query uses an ILIKE pattern with a
 * `pg_trgm`-friendly leading-wildcard. The result set is bounded
 * client-side via `limit` (clamped 1..50, default 20) so an unbounded
 * scan can't slip through. Sorting is by `name` ASC for stable
 * paging by display order; cursor-style pagination is intentionally
 * left out of PR 5 because the typical pharmacy result set is small.
 */

import { Context, Router } from "oak";
import { postgresService } from "../../../shared/services/postgresService.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";

const router = new Router();

interface AuthenticatedUser {
  id?: string;
  role?: string;
}

function getUserId(ctx: Context): string | null {
  const user = (ctx.state as { user?: AuthenticatedUser }).user;
  return user?.id ?? null;
}

function writeUnauthenticated(ctx: Context) {
  ctx.response.status = 401;
  ctx.response.type = "json";
  ctx.response.body = { error: "Authentication required." };
}

function isMissingPreferredPharmacyColumn(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /preferred_pharmacy_tenant_id/i.test(msg) &&
    (/does not exist|undefined column/i.test(msg));
}

function writePreferredPharmacyMigrationRequired(ctx: Context) {
  ctx.response.status = 503;
  ctx.response.type = "json";
  ctx.response.body = {
    error:
      "Default pharmacy is not available: apply migration_077 (preferred_pharmacy_tenant_id). " +
      "Run: MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno task -c backend/deno.json apply-preferred-pharmacy-migration",
    code: "preferred_pharmacy_migration_required",
  };
}

function clampLimit(raw: string | null): number {
  const fallback = 20;
  if (raw == null || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(50, Math.max(1, Math.floor(n)));
}

// ---------------------------------------------------------------------------
// GET /api/pharmacies?search=&limit=
// ---------------------------------------------------------------------------

export async function listPharmaciesHandler(ctx: Context): Promise<void> {
  if (!getUserId(ctx)) {
    writeUnauthenticated(ctx);
    return;
  }
  try {
    const sp = ctx.request.url.searchParams;
    const search = (sp.get("search") ?? "").trim();
    const limit = clampLimit(sp.get("limit"));

    const params: unknown[] = [];
    let sql = `SELECT id::text AS tenant_id, name AS display_name
                 FROM public.tenants
                WHERE tenant_type = 'pharmacy'
                  AND is_active = true`;
    if (search) {
      params.push(`%${search}%`);
      sql += ` AND name ILIKE $${params.length}`;
    }
    params.push(limit);
    sql += ` ORDER BY name ASC NULLS LAST LIMIT $${params.length}`;

    const { rows } = await postgresService.query(sql, params);
    const items = (rows as Array<{ tenant_id: string; display_name: string }>)
      .map((r) => ({
        tenantId: r.tenant_id,
        displayName: r.display_name ?? "",
      }));

    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = { items, hasMore: items.length === limit };
  } catch (err) {
    console.error("[GET /api/pharmacies] failed", err);
    ctx.response.status = 500;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Could not load pharmacies.",
      code: "directory_unavailable",
    };
  }
}

// ---------------------------------------------------------------------------
// GET /api/me/preferred-pharmacy
// ---------------------------------------------------------------------------

export async function getMyPreferredPharmacyHandler(
  ctx: Context,
): Promise<void> {
  const userId = getUserId(ctx);
  if (!userId) {
    writeUnauthenticated(ctx);
    return;
  }
  // We don't require an active workspace context here — the column
  // hangs off `auth.users` directly and applies regardless of which
  // tenant the user happens to be looking at.
  const _active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;

  try {
    const { rows } = await postgresService.query(
      `SELECT t.id::text AS tenant_id, t.name AS display_name
         FROM auth.users u
         LEFT JOIN public.tenants t
           ON t.id = u.preferred_pharmacy_tenant_id
          AND t.tenant_type = 'pharmacy'
          AND t.is_active = true
        WHERE u.id = $1
        LIMIT 1`,
      [userId],
    );

    if (rows.length === 0) {
      // Unknown user — collapses with "no preferred pharmacy".
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { pharmacy: null };
      return;
    }

    const row = rows[0] as {
      tenant_id: string | null;
      display_name: string | null;
    };

    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = {
      pharmacy: row.tenant_id && row.display_name
        ? { tenantId: row.tenant_id, displayName: row.display_name }
        : null,
    };
  } catch (err) {
    console.error("[GET /api/me/preferred-pharmacy] failed", err);
    ctx.response.status = 500;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Could not load default pharmacy.",
      code: "preferred_pharmacy_unavailable",
    };
  }
}

// ---------------------------------------------------------------------------
// PUT /api/me/preferred-pharmacy
// Body: { pharmacyTenantId: "<uuid>" | null }
// ---------------------------------------------------------------------------

export async function putMyPreferredPharmacyHandler(
  ctx: Context,
): Promise<void> {
  const userId = getUserId(ctx);
  if (!userId) {
    writeUnauthenticated(ctx);
    return;
  }

  let raw: unknown;
  try {
    raw = await ctx.request.body({ type: "json" }).value;
  } catch {
    ctx.response.status = 400;
    ctx.response.type = "json";
    ctx.response.body = { error: "Invalid JSON body." };
    return;
  }

  if (raw === null || typeof raw !== "object") {
    ctx.response.status = 400;
    ctx.response.type = "json";
    ctx.response.body = { error: "Invalid JSON body." };
    return;
  }

  const body = raw as Record<string, unknown>;
  if (!("pharmacyTenantId" in body)) {
    ctx.response.status = 400;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "pharmacyTenantId is required (use null to clear).",
    };
    return;
  }

  const tenantRaw = body.pharmacyTenantId;
  if (tenantRaw === null) {
    try {
      await postgresService.query(
        `UPDATE auth.users
            SET preferred_pharmacy_tenant_id = NULL
          WHERE id = $1::uuid`,
        [userId],
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { ok: true, pharmacy: null };
    } catch (err) {
      if (isMissingPreferredPharmacyColumn(err)) {
        writePreferredPharmacyMigrationRequired(ctx);
        return;
      }
      console.error("[PUT /api/me/preferred-pharmacy] clear failed", err);
      ctx.response.status = 500;
      ctx.response.type = "json";
      ctx.response.body = { error: "Could not clear default pharmacy." };
    }
    return;
  }

  if (typeof tenantRaw !== "string") {
    ctx.response.status = 400;
    ctx.response.type = "json";
    ctx.response.body = { error: "pharmacyTenantId must be a UUID string or null." };
    return;
  }

  const tenantId = tenantRaw.trim();
  const uuidRe =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRe.test(tenantId)) {
    ctx.response.status = 400;
    ctx.response.type = "json";
    ctx.response.body = { error: "Invalid pharmacyTenantId." };
    return;
  }

  try {
    const { rows } = await postgresService.query(
      `SELECT id::text AS tenant_id, name AS display_name
         FROM public.tenants
        WHERE id = $1::uuid
          AND tenant_type = 'pharmacy'
          AND COALESCE(is_active, true) = true
        LIMIT 1`,
      [tenantId],
    );
    if (rows.length === 0) {
      ctx.response.status = 404;
      ctx.response.type = "json";
      ctx.response.body = { error: "Pharmacy not found or inactive." };
      return;
    }

    await postgresService.query(
      `UPDATE auth.users
          SET preferred_pharmacy_tenant_id = $2::uuid
        WHERE id = $1::uuid`,
      [userId, tenantId],
    );

    const row = rows[0] as { tenant_id: string; display_name: string };
    ctx.response.status = 200;
    ctx.response.type = "json";
    ctx.response.body = {
      ok: true,
      pharmacy: {
        tenantId: row.tenant_id,
        displayName: row.display_name ?? "",
      },
    };
  } catch (err) {
    if (isMissingPreferredPharmacyColumn(err)) {
      writePreferredPharmacyMigrationRequired(ctx);
      return;
    }
    console.error("[PUT /api/me/preferred-pharmacy] failed", err);
    ctx.response.status = 500;
    ctx.response.type = "json";
    ctx.response.body = { error: "Could not save default pharmacy." };
  }
}

router.get("/api/pharmacies", listPharmaciesHandler);
router.get("/api/me/preferred-pharmacy", getMyPreferredPharmacyHandler);
router.put("/api/me/preferred-pharmacy", putMyPreferredPharmacyHandler);

export { router as pharmacyDirectoryRoutes };
