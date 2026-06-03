/**
 * Phase 2 PR 6a — outbound payment request routes.
 *
 *   POST /api/pharmacy/prescriptions/:inboxId/lock-for-payment
 *        (pharmacist) locks the assembled basket and creates the
 *        first Stripe checkout session.
 *
 *   POST /api/prescriptions/orders/:orderId/request-payment
 *        (patient) renews the checkout session for a locked order.
 *
 *   GET  /api/prescriptions/orders/:orderId/payment-info
 *        (patient) reads the locked order + items + current open
 *        session (or null).
 *
 * All three routes:
 *   - require an authenticated user
 *   - apply a role guard (pharmacy vs patient)
 *   - parse params + body, build a PrescriptionActor, dispatch to
 *     `OrderPaymentService`, render JSON
 *
 * Business policy stays in the service; this file is wiring only.
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  OrderPaymentService,
  defaultOrderPaymentService,
} from "../services/orderPaymentServiceFactory.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";
import type {
  LockOrderForPaymentInput,
  RequestPaymentSessionInput,
} from "../types/index.ts";

const PHARMACY_ROLES = ["pharmacist", "pharmacy_owner"];
const PATIENT_ROLES = ["patient"];

const router = new Router();
const pharmacyGuard = requireRole(PHARMACY_ROLES);
const patientGuard = requireRole(PATIENT_ROLES);

function buildActor(ctx: Context): PrescriptionActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;

  if (!user?.id) return null;

  // Patient routes don't require a pharmacy tenant context; the
  // service-side guard does the right thing either way.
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
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("STRIPE_SECRET_KEY")) {
    ctx.response.status = 503;
    ctx.response.type = "json";
    ctx.response.body = {
      error:
        "Stripe is not configured. Set STRIPE_SECRET_KEY in backend env and restart the API.",
      code: "stripe_not_configured",
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
    return;
  }
  console.error("[orderPaymentRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readJsonBody<T>(
  ctx: Context,
): Promise<T> {
  // Empty bodies are valid for both endpoints (defaults apply).
  const contentLength = ctx.request.headers.get("content-length");
  if (!contentLength || contentLength === "0") {
    return {} as T;
  }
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
// POST /api/pharmacy/prescriptions/:inboxId/lock-for-payment
// ---------------------------------------------------------------------------

export function lockForPaymentHandler(service?: OrderPaymentService) {
  return async (
    ctx: RouterContext<
      "/api/pharmacy/prescriptions/:inboxId/lock-for-payment"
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
      const body = await readJsonBody<LockOrderForPaymentInput>(ctx);
      const resolved = service ?? defaultOrderPaymentService();
      const summary = await resolved.lockForPayment(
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
// POST /api/prescriptions/orders/:orderId/request-payment
// ---------------------------------------------------------------------------

export function requestPaymentHandler(service?: OrderPaymentService) {
  return async (
    ctx: RouterContext<"/api/prescriptions/orders/:orderId/request-payment">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const body = await readJsonBody<RequestPaymentSessionInput>(ctx);
      const resolved = service ?? defaultOrderPaymentService();
      const summary = await resolved.renewPaymentSession(
        actor,
        ctx.params.orderId ?? "",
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
// GET /api/prescriptions/orders/:orderId/payment-info
// ---------------------------------------------------------------------------

export function paymentInfoHandler(service?: OrderPaymentService) {
  return async (
    ctx: RouterContext<"/api/prescriptions/orders/:orderId/payment-info">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const resolved = service ?? defaultOrderPaymentService();
      const info = await resolved.getPaymentInfo(
        actor,
        ctx.params.orderId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = info;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.post(
  "/api/pharmacy/prescriptions/:inboxId/lock-for-payment",
  pharmacyGuard,
  lockForPaymentHandler(),
);
router.post(
  "/api/prescriptions/orders/:orderId/request-payment",
  patientGuard,
  requestPaymentHandler(),
);
router.get(
  "/api/prescriptions/orders/:orderId/payment-info",
  patientGuard,
  paymentInfoHandler(),
);

export const orderPaymentRoutes = router;
