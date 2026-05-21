/**
 * Pharmacy medication catalog lookup (platform databank).
 *
 *   GET /api/pharmacy/medication-catalog
 *   GET /api/pharmacy/medication-catalog/:medicationCatalogId
 */

import { Context, Router, RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { buildPrescriptionActor } from "../../prescriptions/routes/buildPrescriptionActor.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  PharmacyMedicationCatalogService,
  pharmacyMedicationCatalogService,
} from "../services/pharmacyMedicationCatalogService.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";
import type { MedicationCatalogSortKey } from "../repositories/medicationCatalogSearchRepository.ts";

const PHARMACY_ROLES = ["pharmacist", "pharmacy_owner"];
const SOURCE_SYSTEMS = new Set([
  "BDPM",
  "EMA",
  "CNS_LU",
  "VIDAL",
  "INTERNAL",
]);
const SORT_KEYS = new Set(["name", "substance", "code"]);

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

function parseOptionalBoolean(
  value: string | null,
): boolean | undefined {
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

function parseCatalogSearchParams(url: URL) {
  const search = url.searchParams.get("search") ?? undefined;
  const country = url.searchParams.get("country") ?? undefined;
  const limit = Number(url.searchParams.get("limit") ?? "50");
  const offset = Number(url.searchParams.get("offset") ?? "0");
  const dosageForm = url.searchParams.get("dosageForm") ?? undefined;
  const atcCode = url.searchParams.get("atcCode") ?? undefined;

  const sourceRaw = url.searchParams.get("sourceSystem");
  const sourceSystem = sourceRaw &&
      SOURCE_SYSTEMS.has(sourceRaw.toUpperCase())
    ? sourceRaw.toUpperCase() as MedicationSourceSystem
    : undefined;

  const sortRaw = url.searchParams.get("sortBy");
  const sortBy = sortRaw && SORT_KEYS.has(sortRaw)
    ? sortRaw as MedicationCatalogSortKey
    : undefined;
  const sortDirRaw = url.searchParams.get("sortDir");
  const sortDir = sortDirRaw === "desc" ? "desc" as const : sortDirRaw === "asc"
    ? "asc" as const
    : undefined;

  return {
    search,
    sourceSystem,
    prescriptionRequired: parseOptionalBoolean(
      url.searchParams.get("prescriptionRequired"),
    ),
    securedPrescriptionRequired: parseOptionalBoolean(
      url.searchParams.get("securedPrescriptionRequired"),
    ),
    controlledSubstanceFlag: parseOptionalBoolean(
      url.searchParams.get("controlledSubstanceFlag"),
    ),
    country,
    dosageForm,
    atcCode,
    sortBy,
    sortDir,
    limit,
    offset,
  };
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

    try {
      const result = await service.search(
        actor,
        parseCatalogSearchParams(new URL(ctx.request.url)),
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function getPharmacyMedicationCatalogItemHandler(
  service: PharmacyMedicationCatalogService = pharmacyMedicationCatalogService,
) {
  return async (
    ctx: RouterContext<"/api/pharmacy/medication-catalog/:medicationCatalogId">,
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
  "/api/pharmacy/medication-catalog",
  pharmacyGuard,
  listPharmacyMedicationCatalogHandler(),
);

router.get(
  "/api/pharmacy/medication-catalog/:medicationCatalogId",
  pharmacyGuard,
  getPharmacyMedicationCatalogItemHandler(),
);

export default router;
