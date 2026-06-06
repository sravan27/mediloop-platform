/**
 * PR 1 — Patient payment methods (Stripe references only).
 *
 * Payment data boundary: no PAN, CVV, or raw tokens in API responses.
 * @see docs/architecture/mediloop-payment-reimbursement-compliance-pr-plan.md
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import {
  PatientPaymentMethodService,
  PatientPaymentMethodServiceError,
  patientPaymentMethodService,
} from "../services/patientPaymentMethodService.ts";
import {
  assertNoSensitivePaymentFields,
} from "../services/paymentDataBoundary.ts";

const router = new Router();
const patientGuard = requireRole(["patient"]);

function auditCtx(ctx: Context) {
  return {
    ipAddress: ctx.request.ip,
    userAgent: ctx.request.headers.get("user-agent") ?? undefined,
  };
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PatientPaymentMethodServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  console.error("[patientPaymentMethods]", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

function jsonBody(ctx: Context, status: number, body: Record<string, unknown>): void {
  assertNoSensitivePaymentFields(body);
  ctx.response.status = status;
  ctx.response.type = "json";
  ctx.response.body = body;
}

export function listPaymentMethodsHandler(
  service: PatientPaymentMethodService = patientPaymentMethodService,
) {
  return async (ctx: RouterContext<"/api/me/payment-methods">): Promise<void> => {
    const user = (ctx.state as { user?: { id?: string } }).user;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const paymentMethods = await service.list(user.id);
      jsonBody(ctx, 200, { paymentMethods });
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function createSetupSessionHandler(
  service: PatientPaymentMethodService = patientPaymentMethodService,
) {
  return async (
    ctx: RouterContext<"/api/me/payment-methods/setup-session">,
  ): Promise<void> => {
    const user = (ctx.state as { user?: { id?: string } }).user;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      let returnView: "payments" | "profile" | undefined;
      try {
        const body = await ctx.request.body({ type: "json" }).value as {
          returnView?: string;
        };
        if (body.returnView === "payments" || body.returnView === "profile") {
          returnView = body.returnView;
        }
      } catch {
        // optional body — default profile return
      }
      const session = await service.createSetupSession(user.id, { returnView });
      jsonBody(ctx, 200, session);
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function syncPaymentMethodsHandler(
  service: PatientPaymentMethodService = patientPaymentMethodService,
) {
  return async (
    ctx: RouterContext<"/api/me/payment-methods/sync">,
  ): Promise<void> => {
    const user = (ctx.state as { user?: { id?: string } }).user;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    let body: { sessionId?: string };
    try {
      body = await ctx.request.body({ type: "json" }).value as {
        sessionId?: string;
      };
    } catch {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid JSON" };
      return;
    }

    const sessionId = typeof body.sessionId === "string"
      ? body.sessionId.trim()
      : "";
    if (!sessionId) {
      ctx.response.status = 400;
      ctx.response.body = { error: "sessionId is required" };
      return;
    }

    try {
      const paymentMethods = await service.syncFromCheckoutSession(
        user.id,
        sessionId,
        auditCtx(ctx),
      );
      jsonBody(ctx, 200, { paymentMethods });
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function setDefaultPaymentMethodHandler(
  service: PatientPaymentMethodService = patientPaymentMethodService,
) {
  return async (
    ctx: RouterContext<"/api/me/payment-methods/:id/default">,
  ): Promise<void> => {
    const user = (ctx.state as { user?: { id?: string } }).user;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const paymentMethod = await service.setDefault(
        user.id,
        ctx.params.id ?? "",
        auditCtx(ctx),
      );
      jsonBody(ctx, 200, { paymentMethod });
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function removePaymentMethodHandler(
  service: PatientPaymentMethodService = patientPaymentMethodService,
) {
  return async (
    ctx: RouterContext<"/api/me/payment-methods/:id">,
  ): Promise<void> => {
    const user = (ctx.state as { user?: { id?: string } }).user;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      await service.remove(user.id, ctx.params.id ?? "", auditCtx(ctx));
      jsonBody(ctx, 200, { ok: true });
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function updatePaymentMethodHandler(
  service: PatientPaymentMethodService = patientPaymentMethodService,
) {
  return async (
    ctx: RouterContext<"/api/me/payment-methods/:id">,
  ): Promise<void> => {
    const user = (ctx.state as { user?: { id?: string } }).user;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    let body: { nickname?: string | null; cardTheme?: string };
    try {
      body = await ctx.request.body({ type: "json" }).value as {
        nickname?: string | null;
        cardTheme?: string;
      };
    } catch {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid JSON" };
      return;
    }

    const cardTheme =
      body.cardTheme === "light" || body.cardTheme === "dark"
        ? body.cardTheme
        : undefined;

    try {
      const paymentMethod = await service.updateDisplayPreferences(
        user.id,
        ctx.params.id ?? "",
        {
          nickname: body.nickname,
          cardTheme,
        },
      );
      jsonBody(ctx, 200, { paymentMethod });
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/me/payment-methods",
  patientGuard,
  listPaymentMethodsHandler(),
);
router.post(
  "/api/me/payment-methods/setup-session",
  patientGuard,
  createSetupSessionHandler(),
);
router.post(
  "/api/me/payment-methods/sync",
  patientGuard,
  syncPaymentMethodsHandler(),
);
router.patch(
  "/api/me/payment-methods/:id/default",
  patientGuard,
  setDefaultPaymentMethodHandler(),
);
router.patch(
  "/api/me/payment-methods/:id",
  patientGuard,
  updatePaymentMethodHandler(),
);
router.delete(
  "/api/me/payment-methods/:id",
  patientGuard,
  removePaymentMethodHandler(),
);

export const patientPaymentMethodsRoutes = router;
