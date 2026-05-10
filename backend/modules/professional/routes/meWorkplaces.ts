/**
 * Slice 9b — Workplace cluster API.
 *
 * The frontend (Workplaces view, top-bar tenant switcher) needs to:
 *   1. List every workplace the current user belongs to;
 *   2. Mark one of them as the user's primary workplace;
 *   3. Leave a workplace they no longer want.
 *
 * `GET /api/auth/me/contexts` already returns the membership list with
 * tenant metadata, so we expose `GET /api/me/workplaces` as a thin alias
 * that strips the `current_context` envelope — so the new "Workplaces"
 * UI doesn't have to know about the active-context machinery.
 *
 * Mutations (`PATCH .../primary`, `POST .../leave`) are new and:
 *   - run inside an explicit transaction so we never end up with two
 *     primaries or with a user who has no active memberships;
 *   - refuse to mutate the personal-health tenant (Option C invariant —
 *     every user keeps exactly one personal_health workplace);
 *   - refuse to leave the *last remaining* workplace (would orphan the
 *     user from the multi-tenant model entirely);
 *   - automatically promote a fallback membership to primary when the
 *     user leaves their current primary.
 *
 * All routes are JWT-protected — `authMiddleware` runs ahead of them in
 * `main.ts`, so `ctx.state.user.id` is always set when we get here.
 */
import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";

const router = new Router();

type JwtUser = { id?: string; role?: string };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(s: string): boolean {
  return UUID_RE.test(s);
}

function userId(ctx: Context): string | null {
  const id = (ctx.state.user as JwtUser)?.id;
  return id && typeof id === "string" ? id : null;
}

function unauthorized(ctx: Context) {
  ctx.response.status = 401;
  ctx.response.body = { error: "Unauthorized" };
}

type WorkplaceRow = {
  membership_id: string;
  tenant_id: string;
  role: string | null;
  status: string | null;
  is_active: boolean | null;
  is_primary: boolean | null;
  created_at: unknown;
  tenant_name: string | null;
  tenant_type: string | null;
  tenant_schema: string | null;
  tenant_domain: string | null;
  is_personal_health_owner: boolean | null;
};

function shapeWorkplaceRow(row: WorkplaceRow) {
  const status = String(
    row.status ?? (row.is_active === false ? "left" : "active"),
  ).toLowerCase();
  const isActive = row.is_active !== false && status === "active";
  return {
    membership_id: String(row.membership_id),
    tenant_id: String(row.tenant_id),
    role: String(row.role ?? ""),
    status,
    is_active: isActive,
    is_primary: row.is_primary === true,
    created_at: row.created_at,
    tenant: {
      id: String(row.tenant_id),
      name: String(row.tenant_name ?? ""),
      tenant_type: row.tenant_type ? String(row.tenant_type) : null,
      schema: row.tenant_schema ? String(row.tenant_schema) : null,
      domain: row.tenant_domain ? String(row.tenant_domain) : null,
      is_personal_health_owner: row.is_personal_health_owner === true,
    },
  };
}

const SELECT_WORKPLACES_BY_USER = `
  SELECT
    ut.id        AS membership_id,
    ut.tenant_id AS tenant_id,
    ut.role      AS role,
    ut.status    AS status,
    ut.is_active AS is_active,
    ut.is_primary AS is_primary,
    ut.created_at AS created_at,
    t.name        AS tenant_name,
    t.tenant_type AS tenant_type,
    t.schema      AS tenant_schema,
    t.domain      AS tenant_domain,
    (pht.user_id IS NOT NULL) AS is_personal_health_owner
  FROM public.user_tenants ut
  INNER JOIN public.tenants t ON t.id = ut.tenant_id
  LEFT JOIN public.personal_health_tenants pht
    ON pht.tenant_id = ut.tenant_id AND pht.user_id = ut.user_id
  WHERE ut.user_id = $1::uuid
  ORDER BY ut.is_primary DESC, ut.created_at ASC`;

/**
 * GET /api/me/workplaces
 *
 * List all workplaces the caller belongs to. Used by the workspace
 * switcher in the top bar and the Workplaces settings view.
 */
router.get("/api/me/workplaces", async (ctx) => {
  const uid = userId(ctx);
  if (!uid) return unauthorized(ctx);

  try {
    const r = await postgresService.query(SELECT_WORKPLACES_BY_USER, [uid]);
    const workplaces = r.rows.map((row) =>
      shapeWorkplaceRow(row as WorkplaceRow)
    );
    ctx.response.body = { workplaces };
  } catch (e) {
    console.error("[me/workplaces] GET error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load workplaces" };
  }
});

/**
 * PATCH /api/me/workplaces/:membershipId/primary
 *
 * Set this membership as the user's primary workplace. We unset every
 * other membership for the same user atomically so the (user_id,
 * is_primary=true) invariant holds.
 *
 * Personal-health memberships *can* be primary (patients always have
 * theirs as primary), so we don't block on tenant_type here.
 */
router.patch("/api/me/workplaces/:membershipId/primary", async (ctx) => {
  const uid = userId(ctx);
  if (!uid) return unauthorized(ctx);

  const membershipId = (ctx.params.membershipId || "").trim();
  if (!membershipId || !isUuid(membershipId)) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid membership id" };
    return;
  }

  try {
    // Verify the membership belongs to this user and is currently active.
    const exists = await postgresService.query(
      `SELECT id, is_primary, status, is_active
       FROM public.user_tenants
       WHERE id = $1::uuid AND user_id = $2::uuid
       LIMIT 1`,
      [membershipId, uid],
    );
    if (!exists.rows.length) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Workplace not found" };
      return;
    }
    const row = exists.rows[0] as {
      is_primary?: boolean;
      status?: string;
      is_active?: boolean;
    };
    const status = String(row.status ?? "active").toLowerCase();
    if (status !== "active" || row.is_active === false) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "Cannot make a non-active workplace your primary",
      };
      return;
    }

    // Already primary — short-circuit so callers don't have to special-case.
    if (row.is_primary === true) {
      ctx.response.body = { ok: true, membership_id: membershipId };
      return;
    }

    await postgresService.query("BEGIN");
    try {
      await postgresService.query(
        `UPDATE public.user_tenants
         SET is_primary = false, updated_at = NOW()
         WHERE user_id = $1::uuid AND is_primary = true`,
        [uid],
      );
      await postgresService.query(
        `UPDATE public.user_tenants
         SET is_primary = true, updated_at = NOW()
         WHERE id = $1::uuid AND user_id = $2::uuid`,
        [membershipId, uid],
      );
      await postgresService.query("COMMIT");
    } catch (txErr) {
      await postgresService.query("ROLLBACK").catch(() => {});
      throw txErr;
    }

    ctx.response.body = { ok: true, membership_id: membershipId };
  } catch (e) {
    console.error("[me/workplaces] PATCH primary error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to set primary workplace" };
  }
});

/**
 * POST /api/me/workplaces/:membershipId/leave
 *
 * Mark the membership as `status='left'`. Refuses to:
 *   - leave a personal_health tenant (Option C invariant);
 *   - leave the user's last remaining active workplace.
 *
 * If the leave target is the current primary, we promote the oldest
 * remaining active membership to primary so the user is never without
 * one.
 */
router.post("/api/me/workplaces/:membershipId/leave", async (ctx) => {
  const uid = userId(ctx);
  if (!uid) return unauthorized(ctx);

  const membershipId = (ctx.params.membershipId || "").trim();
  if (!membershipId || !isUuid(membershipId)) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid membership id" };
    return;
  }

  try {
    const lookup = await postgresService.query(
      `SELECT ut.id,
              ut.tenant_id::text AS tenant_id,
              ut.is_primary,
              ut.is_active,
              ut.status,
              t.tenant_type
       FROM public.user_tenants ut
       INNER JOIN public.tenants t ON t.id = ut.tenant_id
       WHERE ut.id = $1::uuid AND ut.user_id = $2::uuid
       LIMIT 1`,
      [membershipId, uid],
    );
    if (!lookup.rows.length) {
      ctx.response.status = 404;
      ctx.response.body = { error: "Workplace not found" };
      return;
    }
    const target = lookup.rows[0] as {
      tenant_id: string;
      is_primary?: boolean;
      is_active?: boolean;
      status?: string;
      tenant_type?: string | null;
    };
    const targetStatus = String(target.status ?? "active").toLowerCase();
    if (target.is_active === false || targetStatus !== "active") {
      // Already left / suspended / revoked. Idempotent success.
      ctx.response.body = { ok: true, already_left: true };
      return;
    }

    if ((target.tenant_type ?? "").toLowerCase() === "personal_health") {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "You cannot leave your personal health workspace",
      };
      return;
    }

    // How many other active workplaces does the user have?
    const others = await postgresService.query(
      `SELECT id::text AS id, is_primary
       FROM public.user_tenants
       WHERE user_id = $1::uuid
         AND id <> $2::uuid
         AND COALESCE(is_active, true) = true
         AND COALESCE(status, 'active') = 'active'
       ORDER BY is_primary DESC NULLS LAST, created_at ASC`,
      [uid, membershipId],
    );
    if (!others.rows.length) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "You cannot leave your last remaining workplace",
      };
      return;
    }

    await postgresService.query("BEGIN");
    try {
      await postgresService.query(
        `UPDATE public.user_tenants
         SET status = 'left',
             is_active = false,
             is_primary = false,
             revoked_at = NOW(),
             updated_at = NOW()
         WHERE id = $1::uuid AND user_id = $2::uuid`,
        [membershipId, uid],
      );

      if (target.is_primary === true) {
        const fallbackId = (others.rows[0] as { id: string }).id;
        await postgresService.query(
          `UPDATE public.user_tenants
           SET is_primary = true, updated_at = NOW()
           WHERE id = $1::uuid AND user_id = $2::uuid`,
          [fallbackId, uid],
        );
      }
      await postgresService.query("COMMIT");
    } catch (txErr) {
      await postgresService.query("ROLLBACK").catch(() => {});
      throw txErr;
    }

    ctx.response.body = { ok: true, membership_id: membershipId };
  } catch (e) {
    console.error("[me/workplaces] POST leave error:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to leave workplace" };
  }
});

export const meWorkplacesRoutes = router;
