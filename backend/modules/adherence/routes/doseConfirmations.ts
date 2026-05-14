/**
 * Frontend / Backend PR 9 — patient-side dose-confirmation scaffold.
 *
 * Routes
 * ------
 *   POST /api/adherence/dose-confirmations
 *        Patient logs how a dose went. One row per call.
 *
 *   GET  /api/adherence/plans/:planId/dose-confirmations
 *        Patient + prescriber-of-record + superadmin read a
 *        newest-first timeline. `?limit` clamps to [1, 200];
 *        default 50.
 *
 * Scope guardrails (PR 9)
 * -----------------------
 *   - Patient-owned writes only. Other roles get 403
 *     `role_cannot_log_dose`.
 *   - Reads are tenant-/patient-scoped; misses are returned as
 *     404 `plan_not_found` to avoid existence leaks (same envelope
 *     as the snapshot reads).
 *   - NO contribution to `adherence_score` yet (Phase B engine
 *     ignores `dose_confirmation_score`; the route writes the
 *     row and stops).
 *   - NO outbox emission, NO severe-risk trigger, NO clinical
 *     audit log row. These are patient wellness entries.
 *   - Pharmacist / delivery_provider roles are not in the guard
 *     allowlist on either endpoint and so never reach the service.
 */

import { type Context, Router, type RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  defaultDoseConfirmationService,
  type DoseConfirmationActor,
  DoseConfirmationService,
} from "../services/doseConfirmationService.ts";
import type { CreateDoseConfirmationBody } from "../types/index.ts";

const router = new Router();

// Pharmacist + delivery_provider are intentionally NOT in either
// guard's allowlist — they cannot reach the service at all.
const writeGuard = requireRole(["patient"]);
const readGuard = requireRole([
  "patient",
  "doctor",
  "veterinarian",
  "superadmin",
]);

function buildActor(ctx: Context): DoseConfirmationActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;
  if (!user?.id) return null;
  return {
    userId: user.id,
    role: user.role ?? "",
    tenantId: active?.tenantId ?? "",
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
    };
    return;
  }
  console.error("[doseConfirmationsRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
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

function parseLimit(raw: string | null): number {
  if (!raw) return 50;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) return 50;
  return Math.min(n, 200);
}

// ---------------------------------------------------------------------------
// POST /api/adherence/dose-confirmations
// ---------------------------------------------------------------------------

export function createDoseConfirmationHandler(
  serviceOverride?: DoseConfirmationService,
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
      const body = await readJsonBody<CreateDoseConfirmationBody>(ctx);
      const svc = serviceOverride ?? defaultDoseConfirmationService();
      const row = await svc.create(actor, body);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = { doseConfirmation: row };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/adherence/plans/:planId/dose-confirmations
// ---------------------------------------------------------------------------

export function listDoseConfirmationsHandler(
  serviceOverride?: DoseConfirmationService,
) {
  return async (
    ctx: RouterContext<"/api/adherence/plans/:planId/dose-confirmations">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const planId = ctx.params.planId ?? "";
      const limit = parseLimit(ctx.request.url.searchParams.get("limit"));
      const svc = serviceOverride ?? defaultDoseConfirmationService();
      const rows = await svc.listForPlan(actor, planId, { limit });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { doseConfirmations: rows };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.post(
  "/api/adherence/dose-confirmations",
  writeGuard,
  createDoseConfirmationHandler(),
);
router.get(
  "/api/adherence/plans/:planId/dose-confirmations",
  readGuard,
  listDoseConfirmationsHandler(),
);

export const doseConfirmationRoutes = router;
