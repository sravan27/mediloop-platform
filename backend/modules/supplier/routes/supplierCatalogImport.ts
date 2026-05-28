/**
 * Supplier B2B catalogue batch import + API keys.
 */

import { Context, Router, RouterContext } from "oak";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  SupplierCatalogImportService,
  supplierCatalogImportService,
} from "../services/supplierCatalogImportService.ts";
import {
  SupplierApiKeyService,
  supplierApiKeyService,
} from "../services/supplierApiKeyService.ts";
import type { CatalogImportBatchInput } from "../types/catalogImport.ts";
import {
  buildSupplierActor,
  resolveCatalogImportPrincipal,
} from "./supplierCatalogImportAuth.ts";

const router = new Router();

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
  console.error("[supplierCatalogImport] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

export function importSupplierCatalogHandler(
  service: SupplierCatalogImportService = supplierCatalogImportService,
) {
  return async (ctx: Context): Promise<void> => {
    try {
      const principal = await resolveCatalogImportPrincipal(ctx);
      const body = await ctx.request.body({ type: "json" }).value as CatalogImportBatchInput;
      const stats = await service.importBatch(principal, body);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = stats;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function listSupplierApiKeysHandler(
  service: SupplierApiKeyService = supplierApiKeyService,
) {
  return async (ctx: Context): Promise<void> => {
    try {
      const actor = buildSupplierActor(ctx);
      if (!actor) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      const result = await service.listKeys(actor);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function createSupplierApiKeyHandler(
  service: SupplierApiKeyService = supplierApiKeyService,
) {
  return async (ctx: Context): Promise<void> => {
    try {
      const actor = buildSupplierActor(ctx);
      if (!actor) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      const body = await ctx.request.body({ type: "json" }).value as {
        name?: string;
        scopes?: unknown;
      };
      const result = await service.createKey(actor, {
        name: body.name ?? "",
        scopes: body.scopes,
      });
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = {
        key: result.key,
        apiKey: result.apiKey,
        message:
          "Store this API key securely; it will not be shown again.",
      };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

export function revokeSupplierApiKeyHandler(
  service: SupplierApiKeyService = supplierApiKeyService,
) {
  return async (
    ctx: RouterContext<
      "/api/supplier/api-keys/:keyId/revoke",
      { keyId: string }
    >,
  ): Promise<void> => {
    try {
      const actor = buildSupplierActor(ctx);
      if (!actor) {
        ctx.response.status = 401;
        ctx.response.body = { error: "Unauthorized" };
        return;
      }
      const keyId = ctx.params.keyId ?? "";
      const revoked = await service.revokeKey(actor, keyId);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { key: revoked };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.post("/api/supplier/catalog/import", importSupplierCatalogHandler());
router.get("/api/supplier/api-keys", listSupplierApiKeysHandler());
router.post("/api/supplier/api-keys", createSupplierApiKeyHandler());
router.post(
  "/api/supplier/api-keys/:keyId/revoke",
  revokeSupplierApiKeyHandler(),
);

export const supplierCatalogImportRoutes = router;
