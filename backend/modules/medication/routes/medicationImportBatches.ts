/**
 * Superadmin medication import batches — reporting + BDPM zip upload.
 */

import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  medicationImportReadService,
  MedicationImportReadService,
} from "../services/medicationImportReadService.ts";
import {
  medicationImportDashboardService,
  type MedicationImportDashboardService,
} from "../services/medicationImportDashboardService.ts";
import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";

const router = new Router();

type JwtUser = { id?: string; role?: string };

function requireSuperadmin(ctx: Context): JwtUser | null {
  const user = ctx.state.user as JwtUser | undefined;
  const role = (user?.role || "").toLowerCase();
  if (!user?.id || role !== "superadmin") {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "Forbidden",
      message: "Only superadmin may access medication import reports",
    };
    return null;
  }
  return user;
}

function routeParams(ctx: Context): Record<string, string> {
  return (ctx as unknown as { params: Record<string, string> }).params ?? {};
}

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    .test(id);
}

const SOURCE_SYSTEMS = new Set([
  "BDPM",
  "EMA",
  "CNS_LU",
  "VIDAL",
  "INTERNAL",
]);

export function listImportBatchesHandler(
  service: MedicationImportReadService = medicationImportReadService,
) {
  return async (ctx: Context) => {
    if (!requireSuperadmin(ctx)) return;

    const url = new URL(ctx.request.url);
    const limit = Number(url.searchParams.get("limit") ?? "50");
    const offset = Number(url.searchParams.get("offset") ?? "0");
    const sourceSystemRaw = url.searchParams.get("sourceSystem");
    const sourceSystem = sourceSystemRaw &&
        SOURCE_SYSTEMS.has(sourceSystemRaw.toUpperCase())
      ? sourceSystemRaw.toUpperCase() as MedicationSourceSystem
      : undefined;

    const result = await service.listBatches({
      limit: Number.isFinite(limit) ? limit : 50,
      offset: Number.isFinite(offset) ? offset : 0,
      sourceSystem,
    });

    ctx.response.status = 200;
    ctx.response.body = result;
  };
}

export function getImportBatchHandler(
  service: MedicationImportReadService = medicationImportReadService,
) {
  return async (ctx: Context) => {
    if (!requireSuperadmin(ctx)) return;

    const batchId = routeParams(ctx).batchId;
    if (!isUuid(batchId)) {
      ctx.response.status = 400;
      ctx.response.body = { error: "invalid_batch_id" };
      return;
    }

    const batch = await service.getBatchDetail(batchId);
    if (!batch) {
      ctx.response.status = 404;
      ctx.response.body = { error: "batch_not_found" };
      return;
    }

    ctx.response.status = 200;
    ctx.response.body = { batch };
  };
}

export function listImportBatchSourceRecordsHandler(
  service: MedicationImportReadService = medicationImportReadService,
) {
  return async (ctx: Context) => {
    if (!requireSuperadmin(ctx)) return;

    const batchId = routeParams(ctx).batchId;
    if (!isUuid(batchId)) {
      ctx.response.status = 400;
      ctx.response.body = { error: "invalid_batch_id" };
      return;
    }

    const url = new URL(ctx.request.url);
    const limit = Number(url.searchParams.get("limit") ?? "100");
    const offset = Number(url.searchParams.get("offset") ?? "0");
    const applyStatus = url.searchParams.get("applyStatus") ?? undefined;
    const includePayload = url.searchParams.get("includePayload") === "true";

    if (includePayload) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "include_payload_not_supported",
        message:
          "Full normalized payloads are not exposed via API. Use summary fields only.",
      };
      return;
    }

    const allowedStatuses = new Set([
      "pending",
      "applied",
      "skipped",
      "conflict",
      "error",
    ]);
    if (applyStatus && !allowedStatuses.has(applyStatus)) {
      ctx.response.status = 400;
      ctx.response.body = { error: "invalid_apply_status" };
      return;
    }

    const result = await service.listSourceRecords(batchId, {
      limit: Number.isFinite(limit) ? limit : 100,
      offset: Number.isFinite(offset) ? offset : 0,
      applyStatus: applyStatus as
        | "pending"
        | "applied"
        | "skipped"
        | "conflict"
        | "error"
        | undefined,
    });

    if (!result) {
      ctx.response.status = 404;
      ctx.response.body = { error: "batch_not_found" };
      return;
    }

    ctx.response.status = 200;
    ctx.response.body = result;
  };
}

function parseOptionalInt(raw: string | undefined): number | undefined {
  if (!raw?.trim()) return undefined;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function uploadBdpmImportHandler(
  service: MedicationImportDashboardService = medicationImportDashboardService,
) {
  return async (ctx: Context) => {
    const user = requireSuperadmin(ctx);
    if (!user) return;

    const contentType = ctx.request.headers.get("content-type") ?? "";
    if (!contentType.includes("multipart/form-data")) {
      ctx.response.status = 400;
      ctx.response.body = {
        error: "invalid_content_type",
        message: "Expected multipart/form-data with a zip file field named 'file'.",
      };
      return;
    }

    try {
      const body = ctx.request.body({ type: "form-data" });
      const reader = await body.value;
      const MAX_ZIP_BYTES = 250 * 1024 * 1024;
      const formData = await reader.read({
        maxFileSize: MAX_ZIP_BYTES,
        maxSize: MAX_ZIP_BYTES,
      });

      const uploadFile = formData.files?.find((f) => f.name === "file");
      const zipBytes = uploadFile?.content ?? null;
      const sourceVersion = formData.fields.sourceVersion ?? "";
      const mode: "dry_run" | "apply" = formData.fields.mode === "dry_run"
        ? "dry_run"
        : "apply";
      const limit = parseOptionalInt(formData.fields.limit);
      const chunkSize = parseOptionalInt(formData.fields.chunkSize);
      const disableOutbox = true;

      if (!zipBytes?.length) {
        ctx.response.status = 400;
        ctx.response.body = {
          error: "file_required",
          message: "Upload a .zip archive containing BDPM flat files.",
        };
        return;
      }

      const input = {
        zipBytes,
        sourceVersion,
        mode,
        createdBy: user.id!,
        limit,
        chunkSize,
        disableOutbox,
      };

      if (mode === "dry_run") {
        const report = await service.runDryRunImport(input);
        ctx.response.status = 200;
        ctx.response.body = { dryRun: true, report };
        return;
      }

      const started = await service.startApplyImport(input);
      ctx.response.status = 202;
      ctx.response.body = started;
    } catch (err) {
      console.error("[medication-import-upload]", err);
      ctx.response.status = 500;
      ctx.response.body = {
        error: "import_upload_failed",
        message: err instanceof Error ? err.message : String(err),
      };
    }
  };
}

router.post(
  "/api/medication/import-batches/bdpm-upload",
  uploadBdpmImportHandler(),
);

router.get(
  "/api/medication/import-batches",
  listImportBatchesHandler(),
);
router.get(
  "/api/medication/import-batches/:batchId",
  getImportBatchHandler(),
);
router.get(
  "/api/medication/import-batches/:batchId/source-records",
  listImportBatchSourceRecordsHandler(),
);

export const medicationImportBatchRoutes = router;
