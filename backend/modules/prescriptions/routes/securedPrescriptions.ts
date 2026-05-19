/**
 * Secured prescription routes — Level 2 Mediloop layer.
 *
 *   GET  /api/prescriptions/verify/:token              — public minimal verification
 *   GET  /api/prescriptions/:id/secured-artifacts      — artifact summaries
 *   POST /api/prescriptions/:id/secure                 — create / re-secure (supersedes)
 *   POST /api/prescriptions/:id/secured-artifacts/:artifactId/revoke
 *   POST /api/prescriptions/:id/secured-verify           — authenticated richer verify
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { buildPrescriptionActor } from "./buildPrescriptionActor.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import {
  SecuredPrescriptionService,
  securedPrescriptionService,
} from "../services/securedPrescriptionService.ts";

const PRESCRIBER_ROLES = ["doctor", "veterinarian", "dentist", "midwife"];
const READ_ROLES = [
  "doctor",
  "veterinarian",
  "dentist",
  "midwife",
  "patient",
  "pharmacist",
  "pharmacy_owner",
];

const router = new Router();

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
  console.error("[securedPrescriptions] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

function verifyContext(ctx: Context) {
  const forwarded = ctx.request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() ??
    (ctx.request.ip || null);
  return {
    ipAddress: ip,
    userAgent: ctx.request.headers.get("user-agent"),
  };
}

export function publicVerifyHandler(
  service: SecuredPrescriptionService = securedPrescriptionService,
) {
  return async (
    ctx: RouterContext<"/api/prescriptions/verify/:token">,
  ): Promise<void> => {
    try {
      const token = ctx.params.token ?? "";
      const result = await service.verifyPublic(token, verifyContext(ctx));
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function listSecuredArtifactsHandler(
  service: SecuredPrescriptionService = securedPrescriptionService,
) {
  return async (
    ctx: RouterContext<"/api/prescriptions/:id/secured-artifacts">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const artifacts = await service.listArtifacts(
        actor,
        ctx.params.id ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { artifacts };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function securePrescriptionHandler(
  service: SecuredPrescriptionService = securedPrescriptionService,
) {
  return async (
    ctx: RouterContext<"/api/prescriptions/:id/secure">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const result = await service.secure(actor, ctx.params.id ?? "");
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function revokeSecuredArtifactHandler(
  service: SecuredPrescriptionService = securedPrescriptionService,
) {
  return async (
    ctx: RouterContext<
      "/api/prescriptions/:id/secured-artifacts/:artifactId/revoke"
    >,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const result = await service.revokeArtifact(
        actor,
        ctx.params.id ?? "",
        ctx.params.artifactId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function authenticatedVerifyHandler(
  service: SecuredPrescriptionService = securedPrescriptionService,
) {
  return async (
    ctx: RouterContext<"/api/prescriptions/:id/secured-verify">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const result = await service.verifyAuthenticated(
        actor,
        ctx.params.id ?? "",
        verifyContext(ctx),
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/prescriptions/verify/:token",
  publicVerifyHandler(),
);

router.get(
  "/api/prescriptions/:id/secured-artifacts",
  requireRole(READ_ROLES),
  listSecuredArtifactsHandler(),
);

router.post(
  "/api/prescriptions/:id/secure",
  requireRole(PRESCRIBER_ROLES),
  securePrescriptionHandler(),
);

router.post(
  "/api/prescriptions/:id/secured-artifacts/:artifactId/revoke",
  requireRole(PRESCRIBER_ROLES),
  revokeSecuredArtifactHandler(),
);

router.post(
  "/api/prescriptions/:id/secured-verify",
  requireRole(READ_ROLES),
  authenticatedVerifyHandler(),
);

export const securedPrescriptionRoutes = router;
