/**
 * Document verification routes (QR / barcode references).
 *
 *   GET /api/prescriptions/:id/document-verification — authenticated
 *   GET /api/prescriptions/document-verify/:verificationReference — public
 */

import { Router, type RouterContext } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  prescriptionDocumentVerificationService,
} from "../services/prescriptionDocumentVerificationService.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";
import { PrescriptionServiceError } from "../services/errors.ts";

const router = new Router();

function buildActor(ctx: RouterContext<string>): PrescriptionActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;
  if (!user?.id || !active?.tenantId || !active?.membershipId) return null;
  return {
    userId: user.id,
    role: user.role ?? "",
    tenantId: active.tenantId,
    membershipId: active.membershipId,
  };
}

function writeError(ctx: RouterContext<string>, err: unknown): void {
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
  console.error("[prescriptionDocumentVerification] unexpected:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

export function getDocumentVerificationHandler() {
  return async (
    ctx: RouterContext<"/api/prescriptions/:id/document-verification">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const view = await prescriptionDocumentVerificationService.getForPrescription(
        actor,
        ctx.params.id ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = view;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function publicDocumentVerifyHandler() {
  return async (
    ctx: RouterContext<"/api/prescriptions/document-verify/:verificationReference">,
  ): Promise<void> => {
    try {
      const ref = ctx.params.verificationReference ?? "";
      const result = await prescriptionDocumentVerificationService
        .verifyByReference(ref);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/prescriptions/:id/document-verification",
  getDocumentVerificationHandler(),
);
router.get(
  "/api/prescriptions/document-verify/:verificationReference",
  publicDocumentVerifyHandler(),
);

export const prescriptionDocumentVerificationRoutes = router;
