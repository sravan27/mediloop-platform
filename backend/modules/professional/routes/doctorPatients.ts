/**
 * GET /api/doctor/patients?search=
 * Tenant-scoped patient lookup for prescribers (authorized panel only).
 */

import { Context, Router } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import {
  DOCTOR_PATIENT_SEARCH_MIN_LENGTH,
  isPrescriberPatientLookupRole,
  searchPrescriberPatients,
} from "../../prescriptions/services/prescriberPatientAccess.ts";

const router = new Router();

type JwtUser = { id?: string; role?: string };

function roleLower(ctx: Context): string {
  return ((ctx.state.user as JwtUser)?.role || "").toLowerCase();
}

function getActiveContext(ctx: Context): ResolvedActiveContext | undefined {
  return (ctx.state as { activeContext?: ResolvedActiveContext }).activeContext;
}

/** Exported for route tests. */
export async function listDoctorPatientsHandler(ctx: Context): Promise<void> {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return;
  }

  const role = roleLower(ctx);
  if (!isPrescriberPatientLookupRole(role)) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Not allowed to search patients" };
    return;
  }

  const ac = getActiveContext(ctx);
  if (!ac?.tenantId) {
    ctx.response.status = 403;
    ctx.response.body = { error: "No active workspace context" };
    return;
  }

  const search = ctx.request.url.searchParams.get("search")?.trim() ?? "";
  if (search.length > 0 && search.length < DOCTOR_PATIENT_SEARCH_MIN_LENGTH) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: `Search must be at least ${DOCTOR_PATIENT_SEARCH_MIN_LENGTH} characters`,
      code: "search_too_short",
    };
    return;
  }

  try {
    const patients = search.length === 0
      ? []
      : await searchPrescriberPatients(user.id, ac.tenantId, search);
    ctx.response.status = 200;
    ctx.response.body = { patients };
  } catch (e) {
    console.error("[doctorPatients] search failed:", e);
    ctx.response.status = 500;
    ctx.response.body = { error: "Failed to search patients" };
  }
}

router.get("/api/doctor/patients", listDoctorPatientsHandler);

export const doctorPatientsRoutes = router;
