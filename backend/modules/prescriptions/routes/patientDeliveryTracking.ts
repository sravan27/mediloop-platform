/**
 * Patient-safe live delivery tracking (latest location only).
 *
 *   GET /api/patient/deliveries/:deliveryId/tracking
 */

import { Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import {
  deliveryLocationTrackingService,
  DeliveryLocationTrackingService,
} from "../services/deliveryLocationTrackingService.ts";

const router = new Router();
const patientGuard = requireRole(["patient"]);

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
  console.error("[patientDeliveryTracking]", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Internal Server Error" };
}

export function getPatientDeliveryTrackingHandler(
  tracking: DeliveryLocationTrackingService = deliveryLocationTrackingService,
) {
  return async (
    ctx: RouterContext<"/api/patient/deliveries/:deliveryId/tracking">,
  ): Promise<void> => {
    const user = (ctx.state as { user?: { id?: string } }).user;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.body = { error: "Authentication required" };
      return;
    }
    try {
      ctx.response.body = await tracking.getPatientTracking(
        user.id,
        ctx.params.deliveryId ?? "",
      );
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/patient/deliveries/:deliveryId/tracking",
  patientGuard,
  getPatientDeliveryTrackingHandler(),
);

export const patientDeliveryTrackingRoutes = router;
