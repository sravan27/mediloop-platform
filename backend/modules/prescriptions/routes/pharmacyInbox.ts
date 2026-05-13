/**
 * Phase 2 PR 3 — pharmacy-side inbox routes.
 *
 *   GET  /api/pharmacy/prescriptions             — list pharmacy's inbox
 *   GET  /api/pharmacy/prescriptions/:id         — one inbox row + prescription
 *   POST /api/pharmacy/prescriptions/:id/accept  — received → accepted
 *   POST /api/pharmacy/prescriptions/:id/reject  — received → rejected
 *
 * All routes:
 *   - require an authenticated user (global `authMiddleware`)
 *   - require an active context with `tenantId = the pharmacy tenant`
 *     (global `activeContextMiddleware`)
 *   - are guarded by `requireRole(["pharmacist", "pharmacy_owner"])`
 *     so only pharmacy users can reach the handlers
 *
 * Tenant-scoping is enforced again in the service (defence in depth) —
 * each inbox row is filtered by `pharmacy_tenant_id = actor.tenantId`
 * and cross-pharmacy reads return 404, not 403.
 *
 * The `:id` path parameter is the **inbox row id**, not the
 * prescription id. The PR-3 spec uses `/api/pharmacy/prescriptions/:id`
 * but the underlying resource the pharmacist acts on is the inbox row
 * (one row per pharmacy ↔ prescription pair). Using the inbox id
 * keeps the URL stable when the same prescription is routed to
 * multiple pharmacies after a rejection.
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  PharmacyInboxService,
  pharmacyInboxService,
} from "../services/pharmacyInboxService.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";

const PHARMACY_ROLES = ["pharmacist", "pharmacy_owner"];

const router = new Router();
const pharmacyGuard = requireRole(PHARMACY_ROLES);

function buildActor(ctx: Context): PrescriptionActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;

  if (!user?.id || !active?.tenantId || !active?.membershipId) {
    return null;
  }

  const forwarded = ctx.request.headers.get("x-forwarded-for");
  const ipAddress = forwarded?.split(",")[0]?.trim() || ctx.request.ip ||
    undefined;
  const userAgent = ctx.request.headers.get("user-agent") ?? undefined;
  const requestId = ctx.response.headers.get("X-Request-Id") ?? undefined;

  return {
    userId: user.id,
    role: user.role ?? "",
    tenantId: active.tenantId,
    membershipId: active.membershipId,
    ipAddress,
    userAgent,
    requestId,
  };
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
    return;
  }
  console.error("[pharmacyInboxRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readOptionalJsonBody(ctx: Context): Promise<unknown> {
  const contentLength = ctx.request.headers.get("content-length") ?? "0";
  const contentType = ctx.request.headers.get("content-type") ?? "";
  if (contentLength === "0" || !contentType.includes("json")) {
    return {};
  }
  try {
    return await ctx.request.body({ type: "json" }).value;
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }
}

// ---------------------------------------------------------------------------
// GET /api/pharmacy/prescriptions
// ---------------------------------------------------------------------------

export function listInboxHandler(
  service: PharmacyInboxService = pharmacyInboxService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const sp = ctx.request.url.searchParams;
      const page = await service.list(actor, {
        limit: sp.get("limit"),
        status: sp.get("status"),
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { items: page.items };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/pharmacy/prescriptions/:id
// ---------------------------------------------------------------------------

export function getInboxHandler(
  service: PharmacyInboxService = pharmacyInboxService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/prescriptions/:id">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const detail = await service.getById(actor, ctx.params.id ?? "");
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = detail;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/pharmacy/prescriptions/:id/accept
// ---------------------------------------------------------------------------

export function acceptInboxHandler(
  service: PharmacyInboxService = pharmacyInboxService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/prescriptions/:id/accept">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const inbox = await service.accept(actor, ctx.params.id ?? "");
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { inbox };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/pharmacy/prescriptions/:id/reject
// ---------------------------------------------------------------------------

export function rejectInboxHandler(
  service: PharmacyInboxService = pharmacyInboxService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/prescriptions/:id/reject">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const raw = (await readOptionalJsonBody(ctx)) as Record<string, unknown>;
      const reason = typeof raw.reason === "string" ? raw.reason : null;

      const inbox = await service.reject(actor, ctx.params.id ?? "", {
        reason,
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { inbox };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// Router wiring
// ---------------------------------------------------------------------------

router.get(
  "/api/pharmacy/prescriptions",
  pharmacyGuard,
  listInboxHandler(),
);
router.get(
  "/api/pharmacy/prescriptions/:id",
  pharmacyGuard,
  getInboxHandler(),
);
router.post(
  "/api/pharmacy/prescriptions/:id/accept",
  pharmacyGuard,
  acceptInboxHandler(),
);
router.post(
  "/api/pharmacy/prescriptions/:id/reject",
  pharmacyGuard,
  rejectInboxHandler(),
);

export const pharmacyInboxRoutes = router;
