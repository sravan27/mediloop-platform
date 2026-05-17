/**
 * Patient prescription order list — SELECT-only.
 *
 *   GET /api/prescriptions/orders
 *
 * Returns slim rows for the patient's own `pharmacy_orders`, newest
 * first. No items, payment sessions, or pharmacy-internal fields.
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { pharmacyOrderRepository } from "../repositories/pharmacyOrderRepository.ts";

const router = new Router();
const patientGuard = requireRole(["patient"]);

function parseLimit(ctx: Context): number {
  const raw = ctx.request.url.searchParams.get("limit");
  if (!raw) return 50;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) return 50;
  return Math.min(n, 100);
}

export function listPatientOrdersHandler() {
  return async (
    ctx: RouterContext<"/api/prescriptions/orders">,
  ): Promise<void> => {
    const user = (ctx.state as { user?: { id?: string } }).user;
    if (!user?.id) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const orders = await pharmacyOrderRepository.listByPatient(user.id, {
        limit: parseLimit(ctx),
      });
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { orders };
    } catch (err) {
      console.error("[patientPharmacyOrders] list failed:", err);
      ctx.response.status = 500;
      ctx.response.type = "json";
      ctx.response.body = { error: "Internal Server Error" };
    }
  };
}

router.get(
  "/api/prescriptions/orders",
  patientGuard,
  listPatientOrdersHandler(),
);

export const patientPharmacyOrdersRoutes = router;
