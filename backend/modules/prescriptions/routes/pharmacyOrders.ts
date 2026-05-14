/**
 * Phase 2 PR 5 — pharmacy basket / order assembly routes.
 *
 *   POST /api/pharmacy/prescriptions/:inboxId/assemble-order
 *   GET  /api/pharmacy/prescriptions/:inboxId/order
 *
 * Both routes:
 *   - require an authenticated user
 *   - require an active context with `tenantId = pharmacy tenant`
 *   - are guarded by `requireRole(["pharmacist", "pharmacy_owner"])`
 *
 * `:inboxId` is the **pharmacy_prescription_inbox.id** (stable URL
 * across re-routing) — same convention as preparation routes.
 *
 * Both endpoints route through `PharmacyOrderAssemblyService`,
 * which owns:
 *   - validation
 *   - find-or-create on the open draft order (idempotency)
 *   - atomic UPSERT of order items + fulfilment-status mirror
 *   - audit + outbox emission
 *
 * The router file itself stays infrastructural: parse params, build
 * actor, call service, render JSON. Any business rule that needs
 * to live here is wrong — push it to the service.
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  PharmacyOrderAssemblyService,
  pharmacyOrderAssemblyService,
} from "../services/pharmacyOrderAssemblyService.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";
import type { AssembleOrderInput } from "../types/index.ts";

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
  console.error("[pharmacyOrdersRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readJsonBody(ctx: Context): Promise<AssembleOrderInput> {
  try {
    const value = await ctx.request.body({ type: "json" }).value;
    return (value ?? {}) as AssembleOrderInput;
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }
}

// ---------------------------------------------------------------------------
// POST /api/pharmacy/prescriptions/:inboxId/assemble-order
// ---------------------------------------------------------------------------

export function assembleOrderHandler(
  service: PharmacyOrderAssemblyService = pharmacyOrderAssemblyService,
) {
  return async (
    ctx: RouterContext<
      "/api/pharmacy/prescriptions/:inboxId/assemble-order"
    >,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const body = await readJsonBody(ctx);
      const summary = await service.assembleOrder(
        actor,
        ctx.params.inboxId ?? "",
        body,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = summary;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/pharmacy/prescriptions/:inboxId/order
// ---------------------------------------------------------------------------

export function getOrderHandler(
  service: PharmacyOrderAssemblyService = pharmacyOrderAssemblyService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/prescriptions/:inboxId/order">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const summary = await service.getOrder(
        actor,
        ctx.params.inboxId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = summary;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.post(
  "/api/pharmacy/prescriptions/:inboxId/assemble-order",
  pharmacyGuard,
  assembleOrderHandler(),
);
router.get(
  "/api/pharmacy/prescriptions/:inboxId/order",
  pharmacyGuard,
  getOrderHandler(),
);

export const pharmacyOrdersRoutes = router;
