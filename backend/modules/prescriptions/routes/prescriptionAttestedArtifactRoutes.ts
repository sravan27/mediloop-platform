/**
 * Attested upload artifact verification routes (H-track H3).
 *
 *   GET /api/prescriptions/documents/:id/attested-artifact — authenticated
 *   GET /api/prescriptions/upload-document-verify/:verificationReference — public
 */

import { Router, type RouterContext } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  attestedUploadArtifactVerificationService,
} from "../services/attestedUploadArtifactVerificationService.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import {
  clientIpForAudit,
} from "../../auth/services/auditEventService.ts";

const router = new Router();

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function buildActor(ctx: RouterContext<string>): PrescriptionActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;
  if (!user?.id) return null;

  return {
    userId: user.id,
    role: user.role ?? "",
    tenantId: active?.tenantId ?? "",
    membershipId: active?.membershipId ?? "",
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
  console.error("[prescriptionAttestedArtifactRoutes] unexpected:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

export function getAttestedArtifactHandler() {
  return async (
    ctx: RouterContext<"/api/prescriptions/documents/:id/attested-artifact">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    const documentId = (ctx.params.id ?? "").trim();
    if (!UUID_RE.test(documentId)) {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid document id", code: "invalid_id" };
      return;
    }

    try {
      const view = await attestedUploadArtifactVerificationService.getForDocument(
        actor,
        documentId,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = view;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function publicUploadDocumentVerifyHandler() {
  return async (
    ctx: RouterContext<
      "/api/prescriptions/upload-document-verify/:verificationReference"
    >,
  ): Promise<void> => {
    try {
      const ref = ctx.params.verificationReference ?? "";
      const result = await attestedUploadArtifactVerificationService
        .verifyByReference(ref, {
          ipAddress: clientIpForAudit(ctx.request.ip),
          userAgent: ctx.request.headers.get("user-agent"),
        });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/prescriptions/documents/:id/attested-artifact",
  getAttestedArtifactHandler(),
);
router.get(
  "/api/prescriptions/upload-document-verify/:verificationReference",
  publicUploadDocumentVerifyHandler(),
);

export const prescriptionAttestedArtifactRoutes = router;
