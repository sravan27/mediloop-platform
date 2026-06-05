/**
 * PR-18 — Marketplace supplier API key lifecycle (mlp_live_ keys).
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  MarketplaceSupplierApiKeyRepository,
  marketplaceSupplierApiKeyRepository,
} from "../repositories/marketplaceSupplierApiKeyRepository.ts";
import type { MarketplaceSellerActor } from "../types/sellerFulfilment.ts";
import {
  MARKETPLACE_SUPPLIER_API_KEY_SCOPES,
  type MarketplaceSupplierApiKeyRecord,
  type MarketplaceSupplierApiKeyScope,
} from "../types/supplierDeveloper.ts";
import {
  generateMarketplaceSupplierApiKeyRaw,
  hashMarketplaceSupplierApiKey,
  marketplaceSupplierApiKeyPrefix,
} from "../utils/marketplaceSupplierApiKeyCrypto.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseScopes(raw: unknown): MarketplaceSupplierApiKeyScope[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_api_key_scopes",
      "At least one scope is required.",
    );
  }
  const scopes: MarketplaceSupplierApiKeyScope[] = [];
  for (const s of raw) {
    const v = String(s).trim() as MarketplaceSupplierApiKeyScope;
    if (!MARKETPLACE_SUPPLIER_API_KEY_SCOPES.includes(v)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_api_key_scope",
        `Invalid scope: ${s}`,
      );
    }
    scopes.push(v);
  }
  return [...new Set(scopes)];
}

function assertSupplierSeller(actor: MarketplaceSellerActor): void {
  if (actor.tenantType !== "supplier") {
    throw PrescriptionServiceError.forbidden(
      "supplier_workspace_required",
      "Supplier workspace is required to manage API keys.",
    );
  }
}

export class MarketplaceSupplierApiKeyService {
  constructor(
    private readonly keyRepo: MarketplaceSupplierApiKeyRepository =
      marketplaceSupplierApiKeyRepository,
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
  ) {}

  async listKeys(
    actor: MarketplaceSellerActor,
  ): Promise<{ items: MarketplaceSupplierApiKeyRecord[] }> {
    assertSupplierSeller(actor);
    const items = await this.keyRepo.listForSeller(actor.tenantId);
    return { items };
  }

  async createKey(
    actor: MarketplaceSellerActor,
    body: { name: string; scopes: unknown; expiresAt?: string | null },
  ): Promise<{ key: MarketplaceSupplierApiKeyRecord; apiKey: string }> {
    assertSupplierSeller(actor);
    const name = body.name?.trim();
    if (!name) {
      throw PrescriptionServiceError.badRequest(
        "invalid_api_key_name",
        "name is required.",
      );
    }
    const scopes = parseScopes(body.scopes);
    const raw = generateMarketplaceSupplierApiKeyRaw();
    const keyHash = await hashMarketplaceSupplierApiKey(raw);
    const keyPrefix = marketplaceSupplierApiKeyPrefix(raw);
    const key = await this.keyRepo.create({
      sellerTenantId: actor.tenantId,
      name,
      keyPrefix,
      keyHash,
      scopes,
      createdByUserId: actor.userId,
      expiresAt: body.expiresAt ?? null,
    });
    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: actor.tenantId,
      actorTenantId: actor.tenantId,
      actorRole: actor.role,
      action: "create",
      resourceType: "MarketplaceSupplierApiKey",
      resourceId: key.id,
      purpose: "marketplace_supplier_api_key.created",
      outcome: "success",
      metadata: { scopes: key.scopes, keyPrefix: key.keyPrefix },
    });
    return { key, apiKey: raw };
  }

  async revokeKey(
    actor: MarketplaceSellerActor,
    keyIdRaw: string,
  ): Promise<MarketplaceSupplierApiKeyRecord> {
    assertSupplierSeller(actor);
    const keyId = keyIdRaw.trim();
    if (!UUID_RE.test(keyId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_api_key_id",
        "API key id must be a UUID.",
      );
    }
    const revoked = await this.keyRepo.revoke(keyId, actor.tenantId);
    if (!revoked) {
      throw PrescriptionServiceError.notFound(
        "api_key_not_found",
        "API key does not exist or is already revoked.",
      );
    }
    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: actor.tenantId,
      actorTenantId: actor.tenantId,
      actorRole: actor.role,
      action: "update",
      resourceType: "MarketplaceSupplierApiKey",
      resourceId: revoked.id,
      purpose: "marketplace_supplier_api_key.revoked",
      outcome: "success",
      metadata: { keyPrefix: revoked.keyPrefix },
    });
    return revoked;
  }
}

export const marketplaceSupplierApiKeyService =
  new MarketplaceSupplierApiKeyService();
