import { Context } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { isSupplierMembershipRole } from "../authorization/supplierCapabilities.ts";
import {
  SupplierApiKeyRepository,
  supplierApiKeyRepository,
} from "../repositories/supplierApiKeyRepository.ts";
import type { CatalogImportPrincipal } from "../services/supplierCatalogImportService.ts";
import type { SupplierActor } from "../types/supplierActor.ts";
import type { SupplierApiKeyScope } from "../types/supplierApiKey.ts";
import {
  hashSupplierApiKey,
  isSupplierApiKeyFormat,
} from "../utils/supplierApiKeyCrypto.ts";

export function buildSupplierActor(ctx: Context): SupplierActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;
  if (!user?.id || !active?.tenantId || !active?.membershipId) return null;
  const membershipRole = active.tenantRole?.toLowerCase() ?? "";
  const role = isSupplierMembershipRole(membershipRole)
    ? membershipRole
    : (user.role ?? "").toLowerCase();
  return {
    userId: user.id,
    role,
    supplierTenantId: active.tenantId,
    membershipId: active.membershipId,
  };
}

export function extractRawApiKey(ctx: Context): string | null {
  const header = ctx.request.headers.get("Authorization");
  if (header?.startsWith("Bearer ")) {
    const token = header.slice(7).trim();
    if (isSupplierApiKeyFormat(token)) return token;
  }
  const dedicated = ctx.request.headers.get("X-Supplier-Api-Key")?.trim();
  if (dedicated && isSupplierApiKeyFormat(dedicated)) return dedicated;
  return null;
}

export async function resolveCatalogImportPrincipal(
  ctx: Context,
  requiredScope: SupplierApiKeyScope = "supplier.catalog.import",
  keyRepo: SupplierApiKeyRepository = supplierApiKeyRepository,
): Promise<CatalogImportPrincipal> {
  const rawKey = extractRawApiKey(ctx);
  if (rawKey) {
    const hash = await hashSupplierApiKey(rawKey);
    const resolved = await keyRepo.verifyApiKey(hash);
    if (!resolved) {
      throw PrescriptionServiceError.unauthorized(
        "invalid_api_key",
        "Supplier API key is invalid or revoked.",
      );
    }
    if (!resolved.scopes.includes(requiredScope)) {
      throw PrescriptionServiceError.forbidden(
        "missing_api_key_scope",
        `API key requires scope '${requiredScope}'.`,
        { scopes: resolved.scopes },
      );
    }
    return {
      supplierTenantId: resolved.supplierTenantId,
      userId: null,
      membershipId: null,
      role: "supplier_api_key",
      authMode: "api_key",
      apiKeyId: resolved.apiKeyId,
    };
  }

  const actor = buildSupplierActor(ctx);
  if (!actor) {
    throw PrescriptionServiceError.unauthorized(
      "unauthorized",
      "Supplier session or API key is required.",
    );
  }
  return {
    supplierTenantId: actor.supplierTenantId,
    userId: actor.userId,
    membershipId: actor.membershipId,
    role: actor.role,
    authMode: "session",
  };
}
