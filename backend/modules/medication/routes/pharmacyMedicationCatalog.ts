/**
 * Pharmacy medication catalog lookup (platform databank).
 *
 *   GET /api/pharmacy/medication-catalog
 *   GET /api/pharmacy/medication-catalog/facets
 *   GET /api/pharmacy/medication-catalog/:medicationCatalogId
 */

import { Context, Router, RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import { buildPrescriptionActor } from "../../prescriptions/routes/buildPrescriptionActor.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  PharmacyMedicationCatalogService,
  pharmacyMedicationCatalogService,
  type PharmacyMedicationCatalogFilterParams,
  type PharmacyMedicationCatalogSearchParams,
} from "../services/pharmacyMedicationCatalogService.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";
import type { MedicationCatalogSubcategory } from "../catalog/medicationCatalogCategoryTree.ts";
import { findSubcategoryDef } from "../catalog/medicationCatalogCategoryTree.ts";
import type { MedicationCatalogSegment } from "../types/medicationCatalogSegment.ts";
import { MEDICATION_CATALOG_SEGMENTS } from "../types/medicationCatalogSegment.ts";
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
const SEGMENTS = new Set<string>(MEDICATION_CATALOG_SEGMENTS);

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

function parseCatalogSegment(
  raw: string | null,
): MedicationCatalogSegment | undefined {
  if (!raw) return undefined;
  const value = raw.trim().toLowerCase();
  if (SEGMENTS.has(value)) return value as MedicationCatalogSegment;
  return undefined;
}

export function parseCatalogFilterParams(
  url: URL,
): PharmacyMedicationCatalogFilterParams {
  const sourceRaw = url.searchParams.get("sourceSystem");
  const sourceSystem = sourceRaw &&
      SOURCE_SYSTEMS.has(sourceRaw.toUpperCase())
    ? sourceRaw.toUpperCase() as MedicationSourceSystem
    : undefined;

  const subRaw = url.searchParams.get("catalogSubcategory")?.trim();
  const catalogSubcategory = subRaw && findSubcategoryDef(subRaw as MedicationCatalogSubcategory)
    ? subRaw as MedicationCatalogSubcategory
    : undefined;

  return {
    search: url.searchParams.get("search") ?? undefined,
    sourceSystem,
    catalogSegment: parseCatalogSegment(
      url.searchParams.get("catalogSegment"),
    ),
    catalogSubcategory,
    prescriptionRequired: parseOptionalBoolean(
      url.searchParams.get("prescriptionRequired"),
    ),
    securedPrescriptionRequired: parseOptionalBoolean(
      url.searchParams.get("securedPrescriptionRequired"),
    ),
    controlledSubstanceFlag: parseOptionalBoolean(
      url.searchParams.get("controlledSubstanceFlag"),
    ),
    country: url.searchParams.get("country") ?? undefined,
    dosageForm: url.searchParams.get("dosageForm") ?? undefined,
    atcCode: url.searchParams.get("atcCode") ?? undefined,
  };
}

export function parseCatalogSearchParams(url: URL): PharmacyMedicationCatalogSearchParams {
  const limit = Number(url.searchParams.get("limit") ?? "50");
  const offset = Number(url.searchParams.get("offset") ?? "0");

  const sortRaw = url.searchParams.get("sortBy");
  const sortBy = sortRaw && SORT_KEYS.has(sortRaw)
    ? sortRaw as MedicationCatalogSortKey
    : undefined;
  const sortDirRaw = url.searchParams.get("sortDir");
  const sortDir = sortDirRaw === "desc" ? "desc" as const : sortDirRaw === "asc"
    ? "asc" as const
    : undefined;

  return {
    ...parseCatalogFilterParams(url),
    sortBy,
    sortDir,
    limit,
    offset,
  };
}

export function listPharmacyMedicationCatalogFacetsHandler(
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
      const facets = await service.getFacets(
        actor,
        parseCatalogFilterParams(new URL(ctx.request.url)),
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = facets;
    } catch (err) {
      writeError(ctx, err);
    }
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
  "/api/pharmacy/medication-catalog/facets",
  pharmacyGuard,
  listPharmacyMedicationCatalogFacetsHandler(),
);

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
