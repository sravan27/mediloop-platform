/**
 * Phase 2 PR 8 — pharmacist packaging routes.
 *
 *   POST /api/pharmacy/orders/:orderId/packages
 *        Create a package for a paid order (1:1 per order).
 *
 *   POST /api/pharmacy/packages/:packageId/seal
 *        Seal a package and generate the one-shot delivery token.
 *
 *   GET  /api/pharmacy/packages/:packageId
 *        Read package + (if sealed) delivery view. Raw token is
 *        NEVER returned here — only the hash + expiry.
 *
 * All three require:
 *   - an authenticated user
 *   - role guard: pharmacist or pharmacy_owner
 *   - resolved active context (tenantId + membershipId)
 *
 * Business policy lives in PackagingService. This file is wiring
 * only: parse params/body, build a PrescriptionActor, dispatch,
 * render JSON.
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  defaultPackagingService,
  PackagingService,
} from "../services/packagingServiceFactory.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";
import type {
  CreatePackageBody,
  SealPackageBody,
} from "../types/index.ts";

const PHARMACY_ROLES = ["pharmacist", "pharmacy_owner"];

const router = new Router();
const pharmacyGuard = requireRole(PHARMACY_ROLES);

function buildActor(ctx: Context): PrescriptionActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;

  if (!user?.id) return null;

  const tenantId = active?.tenantId ?? "";
  const membershipId = active?.membershipId ?? "";

  const forwarded = ctx.request.headers.get("x-forwarded-for");
  const ipAddress = forwarded?.split(",")[0]?.trim() || ctx.request.ip ||
    undefined;
  const userAgent = ctx.request.headers.get("user-agent") ?? undefined;
  const requestId = ctx.response.headers.get("X-Request-Id") ?? undefined;

  return {
    userId: user.id,
    role: user.role ?? "",
    tenantId,
    membershipId,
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
  console.error("[packagingRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readJsonBody<T>(ctx: Context): Promise<T> {
  const contentLength = ctx.request.headers.get("content-length");
  if (!contentLength || contentLength === "0") return {} as T;
  try {
    const value = await ctx.request.body({ type: "json" }).value;
    return (value ?? {}) as T;
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }
}

// ---------------------------------------------------------------------------
// POST /api/pharmacy/orders/:orderId/packages
// ---------------------------------------------------------------------------

export function createPackageHandler(service?: PackagingService) {
  return async (
    ctx: RouterContext<"/api/pharmacy/orders/:orderId/packages">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const body = await readJsonBody<CreatePackageBody>(ctx);
      const resolved = service ?? defaultPackagingService();
      const pkg = await resolved.createPackage(
        actor,
        ctx.params.orderId ?? "",
        body,
      );
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = { package: pkg };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/pharmacy/packages/:packageId/seal
// ---------------------------------------------------------------------------

export function sealPackageHandler(service?: PackagingService) {
  return async (
    ctx: RouterContext<"/api/pharmacy/packages/:packageId/seal">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const body = await readJsonBody<SealPackageBody>(ctx);
      const resolved = service ?? defaultPackagingService();
      const result = await resolved.sealPackage(
        actor,
        ctx.params.packageId ?? "",
        body,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      // The raw token is intentionally surfaced here — exactly once
      // per seal call. Subsequent GETs never return it.
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/pharmacy/packages/:packageId
// ---------------------------------------------------------------------------

export function getPackageHandler(service?: PackagingService) {
  return async (
    ctx: RouterContext<"/api/pharmacy/packages/:packageId">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const resolved = service ?? defaultPackagingService();
      const view = await resolved.getPackage(
        actor,
        ctx.params.packageId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = view;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.post(
  "/api/pharmacy/orders/:orderId/packages",
  pharmacyGuard,
  createPackageHandler(),
);
router.post(
  "/api/pharmacy/packages/:packageId/seal",
  pharmacyGuard,
  sealPackageHandler(),
);
router.get(
  "/api/pharmacy/packages/:packageId",
  pharmacyGuard,
  getPackageHandler(),
);

export const packagingRoutes = router;
