/**
 * PR3 — pharmacy shortage transfer request routes (patient + pharmacy).
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";
import {
  PharmacyShortageTransferService,
  pharmacyShortageTransferService,
} from "../services/pharmacyShortageTransferService.ts";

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

  const forwarded = ctx.request.headers.get("x-forwarded-for");
  const ipAddress = forwarded?.split(",")[0]?.trim() || ctx.request.ip ||
    undefined;
  const userAgent = ctx.request.headers.get("user-agent") ?? undefined;
  const requestId = ctx.response.headers.get("X-Request-Id") ?? undefined;

  return {
    userId: user.id,
    role: user.role ?? "",
    tenantId: active?.tenantId ?? "",
    membershipId: active?.membershipId ?? "",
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
  console.error("[pharmacyShortageTransferRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readJsonBody(ctx: Context): Promise<unknown> {
  const contentLength = ctx.request.headers.get("content-length");
  if (!contentLength || contentLength === "0") return {};
  try {
    return await ctx.request.body({ type: "json" }).value;
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }
}

export function createPatientTransferRequestHandler(
  service: PharmacyShortageTransferService = pharmacyShortageTransferService,
) {
  return async (
    ctx: RouterContext<
      "/api/patient/shortage-notifications/:notificationId/transfer-requests"
    >,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const transferRequest = await service.createTransferRequest(
        actor,
        ctx.params.notificationId ?? "",
      );
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = { transferRequest };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function getPatientTransferRequestHandler(
  service: PharmacyShortageTransferService = pharmacyShortageTransferService,
) {
  return async (
    ctx: RouterContext<
      "/api/patient/shortage-notifications/:notificationId/transfer-requests"
    >,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const result = await service.getForPatient(
        actor,
        ctx.params.notificationId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function listTargetTransferRequestsHandler(
  service: PharmacyShortageTransferService = pharmacyShortageTransferService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/transfer-requests">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const result = await service.listForTargetPharmacy(actor);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function getTargetTransferRequestHandler(
  service: PharmacyShortageTransferService = pharmacyShortageTransferService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/transfer-requests/:transferRequestId">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const result = await service.getForTargetPharmacy(
        actor,
        ctx.params.transferRequestId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function acceptTargetTransferRequestHandler(
  service: PharmacyShortageTransferService = pharmacyShortageTransferService,
) {
  return async (
    ctx: RouterContext<
      "/api/pharmacy/transfer-requests/:transferRequestId/accept"
    >,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const transferRequest = await service.acceptTransfer(
        actor,
        ctx.params.transferRequestId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { transferRequest };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function rejectTargetTransferRequestHandler(
  service: PharmacyShortageTransferService = pharmacyShortageTransferService,
) {
  return async (
    ctx: RouterContext<
      "/api/pharmacy/transfer-requests/:transferRequestId/reject"
    >,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const body = (await readJsonBody(ctx)) as { reason?: string | null };
      const transferRequest = await service.rejectTransfer(
        actor,
        ctx.params.transferRequestId ?? "",
        body.reason,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { transferRequest };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function listSourceInboxTransferRequestsHandler(
  service: PharmacyShortageTransferService = pharmacyShortageTransferService,
) {
  return async (
    ctx: RouterContext<
      "/api/pharmacy/prescriptions/:inboxId/transfer-requests"
    >,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      const result = await service.listForSourceInbox(
        actor,
        ctx.params.inboxId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.post(
  "/api/patient/shortage-notifications/:notificationId/transfer-requests",
  patientGuard,
  createPatientTransferRequestHandler(),
);
router.get(
  "/api/patient/shortage-notifications/:notificationId/transfer-requests",
  patientGuard,
  getPatientTransferRequestHandler(),
);
router.get(
  "/api/pharmacy/transfer-requests",
  pharmacyGuard,
  listTargetTransferRequestsHandler(),
);
router.get(
  "/api/pharmacy/transfer-requests/:transferRequestId",
  pharmacyGuard,
  getTargetTransferRequestHandler(),
);
router.post(
  "/api/pharmacy/transfer-requests/:transferRequestId/accept",
  pharmacyGuard,
  acceptTargetTransferRequestHandler(),
);
router.post(
  "/api/pharmacy/transfer-requests/:transferRequestId/reject",
  pharmacyGuard,
  rejectTargetTransferRequestHandler(),
);
router.get(
  "/api/pharmacy/prescriptions/:inboxId/transfer-requests",
  pharmacyGuard,
  listSourceInboxTransferRequestsHandler(),
);

export const pharmacyShortageTransferRoutes = router;
