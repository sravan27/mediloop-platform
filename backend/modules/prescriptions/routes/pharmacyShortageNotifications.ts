/**
 * PR1 — pharmacy shortage notification routes (pharmacy + patient).
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  PharmacyShortageNotificationService,
  pharmacyShortageNotificationService,
} from "../services/pharmacyShortageNotificationService.ts";
import {
  NearbyPharmacyStockFinderService,
  nearbyPharmacyStockFinderService,
} from "../services/nearbyPharmacyStockFinderService.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";
import type {
  CreateShortageNotificationInput,
  PatientShortageChoice,
} from "../types/pharmacyShortageNotification.ts";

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
  console.error("[pharmacyShortageNotificationRoutes] unexpected error:", err);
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

export function createShortageNotificationHandler(
  service: PharmacyShortageNotificationService = pharmacyShortageNotificationService,
) {
  return async (
    ctx: RouterContext<
      "/api/pharmacy/prescriptions/:inboxId/shortage-notifications"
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
      const body = (await readJsonBody(ctx)) as CreateShortageNotificationInput;
      const notification = await service.createAndSend(
        actor,
        ctx.params.inboxId ?? "",
        body,
      );
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = { notification };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function listPharmacyShortageNotificationsHandler(
  service: PharmacyShortageNotificationService = pharmacyShortageNotificationService,
) {
  return async (
    ctx: RouterContext<
      "/api/pharmacy/prescriptions/:inboxId/shortage-notifications"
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
      const result = await service.listForInbox(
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

export function listPatientOrderShortageNotificationsHandler(
  service: PharmacyShortageNotificationService = pharmacyShortageNotificationService,
) {
  return async (
    ctx: RouterContext<
      "/api/patient/prescription-orders/:orderId/shortage-notifications"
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
      const result = await service.listForPatientOrder(
        actor,
        ctx.params.orderId ?? "",
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function respondPatientShortageNotificationHandler(
  service: PharmacyShortageNotificationService = pharmacyShortageNotificationService,
) {
  return async (
    ctx: RouterContext<
      "/api/patient/shortage-notifications/:notificationId/respond"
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
      const body = (await readJsonBody(ctx)) as { patientChoice?: string };
      const choice = body.patientChoice as PatientShortageChoice;
      const notification = await service.respond(
        actor,
        ctx.params.notificationId ?? "",
        choice,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { notification };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

function parseLookupQuery(ctx: Context) {
  const url = ctx.request.url;
  const radiusRaw = url.searchParams.get("radiusKm");
  const includePartialRaw = url.searchParams.get("includePartial");
  const anchorLatRaw = url.searchParams.get("anchorLat");
  const anchorLngRaw = url.searchParams.get("anchorLng");

  return {
    radiusKm: radiusRaw != null ? Number(radiusRaw) : undefined,
    includePartial: includePartialRaw != null
      ? includePartialRaw !== "false"
      : undefined,
    anchorLat: anchorLatRaw != null ? Number(anchorLatRaw) : undefined,
    anchorLng: anchorLngRaw != null ? Number(anchorLngRaw) : undefined,
  };
}

export function nearbyPharmaciesForShortageHandler(
  service: NearbyPharmacyStockFinderService = nearbyPharmacyStockFinderService,
) {
  return async (
    ctx: RouterContext<
      "/api/patient/shortage-notifications/:notificationId/nearby-pharmacies"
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
      const result = await service.findNearbyPharmaciesForRemainingItems(
        actor,
        ctx.params.notificationId ?? "",
        parseLookupQuery(ctx),
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function selectTransferCandidateHandler(
  service: NearbyPharmacyStockFinderService = nearbyPharmacyStockFinderService,
) {
  return async (
    ctx: RouterContext<
      "/api/patient/shortage-notifications/:notificationId/select-candidate"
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
      const body = (await readJsonBody(ctx)) as {
        candidatePharmacyTenantId?: string;
      };
      const result = await service.selectTransferCandidate(
        actor,
        ctx.params.notificationId ?? "",
        body.candidatePharmacyTenantId ?? "",
        parseLookupQuery(ctx),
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
  "/api/pharmacy/prescriptions/:inboxId/shortage-notifications",
  pharmacyGuard,
  createShortageNotificationHandler(),
);
router.get(
  "/api/pharmacy/prescriptions/:inboxId/shortage-notifications",
  pharmacyGuard,
  listPharmacyShortageNotificationsHandler(),
);
router.get(
  "/api/patient/prescription-orders/:orderId/shortage-notifications",
  patientGuard,
  listPatientOrderShortageNotificationsHandler(),
);
router.post(
  "/api/patient/shortage-notifications/:notificationId/respond",
  patientGuard,
  respondPatientShortageNotificationHandler(),
);
router.get(
  "/api/patient/shortage-notifications/:notificationId/nearby-pharmacies",
  patientGuard,
  nearbyPharmaciesForShortageHandler(),
);
router.post(
  "/api/patient/shortage-notifications/:notificationId/select-candidate",
  patientGuard,
  selectTransferCandidateHandler(),
);

export const pharmacyShortageNotificationRoutes = router;
