/**
 * GET /api/doctor/prescription-jurisdiction-context
 * Workspace + prescriber hints for default prescription jurisdiction.
 */

import { Context, Router } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { inferCountryCodeFromText } from "../../prescriptions/services/jurisdictionHints.ts";
import { isPrescriberPatientLookupRole } from "../../prescriptions/services/prescriberPatientAccess.ts";

const router = new Router();

type JwtUser = { id?: string; role?: string };

function getActiveContext(ctx: Context): ResolvedActiveContext | undefined {
  return (ctx.state as { activeContext?: ResolvedActiveContext }).activeContext;
}

export async function prescriptionJurisdictionContextHandler(
  ctx: Context,
): Promise<void> {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const role = (user.role ?? "").toLowerCase();
  if (!isPrescriberPatientLookupRole(role)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed" };
    return;
  }

  const ac = getActiveContext(ctx);
  if (!ac?.tenantId) {
    ctx.response.status = 403;
    ctx.response.body = { error: "No active workspace context" };
    return;
  }

  try {
    const { rows } = await postgresService.query(
      `SELECT t.visit_address_line,
              u.city AS doctor_city
         FROM public.tenants t
         LEFT JOIN auth.users u ON u.id = $2::uuid
        WHERE t.id = $1::uuid
        LIMIT 1`,
      [ac.tenantId, user.id],
    );
    const row = rows[0] as Record<string, unknown> | undefined;
    const visitLine = (row?.visit_address_line as string | null)?.trim() || null;
    const doctorCity = (row?.doctor_city as string | null)?.trim() || null;

    const tenantCountryCode = inferCountryCodeFromText(visitLine) ??
      inferCountryCodeFromText(doctorCity);

    ctx.response.status = 200;
    ctx.response.body = {
      tenantCountryCode,
      doctorCity,
      visitAddressLine: visitLine,
      appDefaultCountryCode: (Deno.env.get("MEDILOOP_DEFAULT_PRESCRIPTION_COUNTRY") ??
        "LU").toUpperCase() === "FR"
        ? "FR"
        : "LU",
    };
  } catch (e) {
    console.error("[doctorPrescriptionContext] failed:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to load jurisdiction context" };
  }
}

router.get(
  "/api/doctor/prescription-jurisdiction-context",
  prescriptionJurisdictionContextHandler,
);

export const doctorPrescriptionContextRoutes = router;
