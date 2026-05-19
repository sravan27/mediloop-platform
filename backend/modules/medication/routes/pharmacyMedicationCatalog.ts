/**
 * Pharmacy medication catalog lookup (platform databank).
 *
 *   GET /api/pharmacy/medication-catalog
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { buildPrescriptionActor } from "../../prescriptions/routes/buildPrescriptionActor.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  PharmacyMedicationCatalogService,
  pharmacyMedicationCatalogService,
} from "../services/pharmacyMedicationCatalogService.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";

const PHARMACY_ROLES = ["pharmacist", "pharmacy_owner"];
const SOURCE_SYSTEMS = new Set([
  "BDPM",
  "EMA",
  "CNS_LU",
  "VIDAL",
  "INTERNAL",
]);

const router = new Router();
const pharmacyGuard = requireRole(PHARMACY_ROLES);

function writeError(ctx: Context, err: unknown): void {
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
  console.error("[pharmacyMedicationCatalog] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

export function listPharmacyMedicationCatalogHandler(
  service: PharmacyMedicationCatalogService = pharmacyMedicationCatalogService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    const url = new URL(ctx.request.url);
    const search = url.searchParams.get("search") ?? undefined;
    const country = url.searchParams.get("country") ?? undefined;
    const limit = Number(url.searchParams.get("limit") ?? "50");
    const offset = Number(url.searchParams.get("offset") ?? "0");

    const sourceRaw = url.searchParams.get("sourceSystem");
    const sourceSystem = sourceRaw &&
        SOURCE_SYSTEMS.has(sourceRaw.toUpperCase())
      ? sourceRaw.toUpperCase() as MedicationSourceSystem
      : undefined;

    let prescriptionRequired: boolean | undefined;
    const rxParam = url.searchParams.get("prescriptionRequired");
    if (rxParam === "true") prescriptionRequired = true;
    if (rxParam === "false") prescriptionRequired = false;

    try {
      const result = await service.search(actor, {
        search,
        sourceSystem,
        prescriptionRequired,
        country,
        limit,
        offset,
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
  "/api/pharmacy/medication-catalog",
  pharmacyGuard,
  listPharmacyMedicationCatalogHandler(),
);

export default router;
