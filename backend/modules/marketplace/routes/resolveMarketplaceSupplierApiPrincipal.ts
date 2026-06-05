/**
 * PR-18 — Bearer mlp_live_ API key authentication for /api/supplier/v1/*.
 */

import type { Context } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  MarketplaceSupplierApiKeyRepository,
  marketplaceSupplierApiKeyRepository,
} from "../repositories/marketplaceSupplierApiKeyRepository.ts";
import type {
  MarketplaceSupplierApiKeyScope,
  ResolvedMarketplaceSupplierApiKey,
} from "../types/supplierDeveloper.ts";
import {
  hashMarketplaceSupplierApiKey,
  isMarketplaceSupplierApiKeyFormat,
} from "../utils/marketplaceSupplierApiKeyCrypto.ts";

export type MarketplaceSupplierApiPrincipal = ResolvedMarketplaceSupplierApiKey;

export function extractMarketplaceSupplierApiKey(ctx: Context): string | null {
  const header = ctx.request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return isMarketplaceSupplierApiKeyFormat(token) ? token : null;
}

export async function resolveMarketplaceSupplierApiPrincipal(
  ctx: Context,
  requiredScope: MarketplaceSupplierApiKeyScope,
  keyRepo: MarketplaceSupplierApiKeyRepository =
    marketplaceSupplierApiKeyRepository,
): Promise<MarketplaceSupplierApiPrincipal> {
  const rawKey = extractMarketplaceSupplierApiKey(ctx);
  if (!rawKey) {
    throw PrescriptionServiceError.unauthorized(
      "unauthorized",
      "Authorization: Bearer mlp_live_… is required.",
    );
  }
  const hash = await hashMarketplaceSupplierApiKey(rawKey);
  const resolved = await keyRepo.verifyApiKey(hash);
  if (!resolved) {
    throw PrescriptionServiceError.unauthorized(
      "invalid_api_key",
      "Supplier API key is invalid, revoked, or expired.",
    );
  }
  if (!resolved.scopes.includes(requiredScope)) {
    throw PrescriptionServiceError.forbidden(
      "missing_api_key_scope",
      `API key requires scope '${requiredScope}'.`,
      { scopes: resolved.scopes },
    );
  }
  return resolved;
}
