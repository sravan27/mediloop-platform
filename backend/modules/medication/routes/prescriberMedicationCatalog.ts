/**
 * Prescriber medication catalog lookup (platform databank).
 *
 *   GET /api/prescriptions/medication-catalog
 *   GET /api/prescriptions/medication-catalog/:medicationCatalogId
 */

import { Context, Router, RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { buildPrescriptionActor } from "../../prescriptions/routes/buildPrescriptionActor.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  prescriberMedicationCatalogService,
  type PrescriberMedicationCatalogService,
  type PrescriberMedicationCatalogSearchParams,
} from "../services/prescriberMedicationCatalogService.ts";
import type { MedicationCatalogSortKey } from "../repositories/medicationCatalogSearchRepository.ts";
import { parseCatalogSearchParams } from "./pharmacyMedicationCatalog.ts";

const PRESCRIBER_CATALOG_ROLES = [
  "doctor",
  "veterinarian",
  "dentist",
  "midwife",
  "cabinet_owner",
  "doctor_owner",
  "superadmin",
];

const router = new Router();
const prescriberGuard = requireRole(PRESCRIBER_CATALOG_ROLES);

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
  console.error("[prescriberMedicationCatalog] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

export function listPrescriberMedicationCatalogHandler(
  service: PrescriberMedicationCatalogService = prescriberMedicationCatalogService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const parsed = parseCatalogSearchParams(new URL(ctx.request.url));
      const params: PrescriberMedicationCatalogSearchParams = {
        search: parsed.search,
        sourceSystem: parsed.sourceSystem,
        catalogSegment: parsed.catalogSegment,
        catalogSubcategory: parsed.catalogSubcategory,
        country: parsed.country,
        dosageForm: parsed.dosageForm,
        atcCode: parsed.atcCode,
        sortBy: parsed.sortBy as MedicationCatalogSortKey | undefined,
        sortDir: parsed.sortDir,
        limit: parsed.limit,
        offset: parsed.offset,
      };
      const result = await service.search(actor, params);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function getPrescriberMedicationCatalogItemHandler(
  service: PrescriberMedicationCatalogService = prescriberMedicationCatalogService,
) {
  return async (
    ctx: RouterContext<"/api/prescriptions/medication-catalog/:medicationCatalogId">,
  ): Promise<void> => {
    const actor = buildPrescriptionActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    const medicationCatalogId = ctx.params.medicationCatalogId;
    if (!medicationCatalogId) {
      ctx.response.status = 400;
      ctx.response.type = "json";
      ctx.response.body = { error: "medicationCatalogId is required" };
      return;
    }

    try {
      const item = await service.getById(actor, medicationCatalogId);
      if (!item) {
        ctx.response.status = 404;
        ctx.response.type = "json";
        ctx.response.body = { error: "Medication catalog item not found" };
        return;
      }
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = item;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.get(
  "/api/prescriptions/medication-catalog",
  prescriberGuard,
  listPrescriberMedicationCatalogHandler(),
);

router.get(
  "/api/prescriptions/medication-catalog/:medicationCatalogId",
  prescriberGuard,
  getPrescriberMedicationCatalogItemHandler(),
);

export default router;
