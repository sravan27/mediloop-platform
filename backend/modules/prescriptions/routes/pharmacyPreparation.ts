/**
 * Phase 2 PR 4 — pharmacy preparation routes.
 *
 *   POST /api/pharmacy/prescriptions/:inboxId/start-preparation
 *   GET  /api/pharmacy/prescriptions/:inboxId/preparation
 *
 * Lives in its own router file (rather than alongside the inbox CRUD
 * routes) because the preparation slice is its own concern with its
 * own service — keeps the PR-4 diff localised and easy to revert.
 *
 * Both routes:
 *   - require an authenticated user
 *   - require an active context with `tenantId = pharmacy tenant`
 *   - are guarded by `requireRole(["pharmacist", "pharmacy_owner"])`
 *
 * `:inboxId` is the **pharmacy_prescription_inbox.id**, not the
 * prescription id. See pharmacyInbox.ts for the rationale (stable
 * URL across re-routing).
 *
 * No body parsing — preparation start is purely state-machine; any
 * pharmacist UI knobs (e.g. priority, notes) belong on later
 * PRs and would have their own endpoint.
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  PharmacyPreparationService,
  pharmacyPreparationService,
} from "../services/pharmacyPreparationService.ts";
import {
  PrescriptionDocumentPharmacyService,
  prescriptionDocumentPharmacyService,
} from "../services/prescriptionDocumentPharmacyService.ts";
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
  console.error("[pharmacyPreparationRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// POST /api/pharmacy/prescriptions/:inboxId/start-preparation
// ---------------------------------------------------------------------------

export function startPreparationHandler(
  service: PharmacyPreparationService = pharmacyPreparationService,
) {
  return async (
    ctx: RouterContext<
      "/api/pharmacy/prescriptions/:inboxId/start-preparation"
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
      const summary = await service.startPreparation(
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

// ---------------------------------------------------------------------------
// GET /api/pharmacy/prescriptions/:inboxId/preparation
// ---------------------------------------------------------------------------

export function getPreparationHandler(
  service: PharmacyPreparationService = pharmacyPreparationService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/prescriptions/:inboxId/preparation">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const summary = await service.getPreparation(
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

// ---------------------------------------------------------------------------
// Router wiring — registered before the more generic
// `GET /:id` route inside the inbox router so Oak's matcher picks
// the more specific `/:inboxId/preparation` path first. The two
// routers are mounted in order by main.ts.
// ---------------------------------------------------------------------------

router.post(
  "/api/pharmacy/prescriptions/:inboxId/start-preparation",
  pharmacyGuard,
  startPreparationHandler(),
);
router.get(
  "/api/pharmacy/prescriptions/:inboxId/preparation",
  pharmacyGuard,
  getPreparationHandler(),
);

export function getUploadedDocumentTrustHandler(
  service: PrescriptionDocumentPharmacyService =
    prescriptionDocumentPharmacyService,
) {
  return async (
    ctx: RouterContext<
      "/api/pharmacy/prescriptions/:inboxId/uploaded-document-trust"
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
      const trust = await service.getTrustForInbox(
        actor,
        ctx.params.inboxId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { trust };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function acknowledgeUploadedDocumentTrustHandler(
  service: PrescriptionDocumentPharmacyService =
    prescriptionDocumentPharmacyService,
) {
  return async (
    ctx: RouterContext<
      "/api/pharmacy/prescriptions/:inboxId/uploaded-document-trust/acknowledge"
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
      const trust = await service.acknowledgePharmacyReview(
        actor,
        ctx.params.inboxId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { trust };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/pharmacy/prescriptions/:inboxId/uploaded-document-trust",
  pharmacyGuard,
  getUploadedDocumentTrustHandler(),
);
router.post(
  "/api/pharmacy/prescriptions/:inboxId/uploaded-document-trust/acknowledge",
  pharmacyGuard,
  acknowledgeUploadedDocumentTrustHandler(),
);

export const pharmacyPreparationRoutes = router;
