/**
 * Inventory PR A — read-only pharmacy stock routes.
 *
 *   GET /api/pharmacy/stock — list tenant-scoped stock rows
 */

import { Context, Router } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import {
  PharmacyStockService,
  pharmacyStockService,
} from "../services/pharmacyStockService.ts";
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

  return {
    userId: user.id,
    role: user.role ?? "",
    tenantId: active.tenantId,
    membershipId: active.membershipId,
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
  console.error("[pharmacyStockRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

export function listStockHandler(
  service: PharmacyStockService = pharmacyStockService,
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
        search: sp.get("search"),
        status: sp.get("status"),
        lowStock: sp.get("lowStock"),
        underOrder: sp.get("underOrder"),
        discontinued: sp.get("discontinued"),
        limit: sp.get("limit"),
        offset: sp.get("offset"),
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { items: page.items };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get("/api/pharmacy/stock", pharmacyGuard, listStockHandler());

export const pharmacyStockRoutes = router;
