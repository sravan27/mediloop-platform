/**
 * Pharmacy stock routes — inventory list (PR A) and adjustments (PR B).
 *
 *   GET  /api/pharmacy/stock
 *   GET  /api/pharmacy/stock/summary
 *   GET  /api/pharmacy/stock/:stockItemId/movements
 *   POST /api/pharmacy/stock/:stockItemId/adjust
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import type { AdjustPharmacyStockBody } from "../types/index.ts";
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

async function readJsonBody(ctx: Context): Promise<unknown> {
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

export function stockSummaryHandler(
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
      const summary = await service.inventorySummary(actor);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = summary;
    } catch (err) {
      writeError(ctx, err);
    }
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

export function listStockMovementsHandler(
  service: PharmacyStockService = pharmacyStockService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/stock/:stockItemId/movements">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const sp = ctx.request.url.searchParams;
      const result = await service.listMovements(
        actor,
        ctx.params.stockItemId ?? "",
        { limit: sp.get("limit") },
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function adjustStockHandler(
  service: PharmacyStockService = pharmacyStockService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/stock/:stockItemId/adjust">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const body = (await readJsonBody(ctx)) as AdjustPharmacyStockBody;
      const result = await service.adjust(
        actor,
        ctx.params.stockItemId ?? "",
        body,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get("/api/pharmacy/stock", pharmacyGuard, listStockHandler());
router.get(
  "/api/pharmacy/stock/summary",
  pharmacyGuard,
  stockSummaryHandler(),
);
router.get(
  "/api/pharmacy/stock/:stockItemId/movements",
  pharmacyGuard,
  listStockMovementsHandler(),
);
router.post(
  "/api/pharmacy/stock/:stockItemId/adjust",
  pharmacyGuard,
  adjustStockHandler(),
);

export const pharmacyStockRoutes = router;
