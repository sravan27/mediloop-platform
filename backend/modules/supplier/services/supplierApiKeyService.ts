/**
 * Supplier API key lifecycle — create (plaintext once), list, revoke.
 */

import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { requireSupplierCapability } from "../authorization/supplierAuthorization.ts";
import {
  SupplierApiKeyRepository,
  supplierApiKeyRepository,
} from "../repositories/supplierApiKeyRepository.ts";
import { SupplierTenantRepository, supplierTenantRepository } from "../repositories/supplierTenantRepository.ts";
import type { SupplierActor } from "../types/supplierActor.ts";
import {
  SUPPLIER_API_KEY_SCOPES,
  type SupplierApiKeyRecord,
  type SupplierApiKeyScope,
} from "../types/supplierApiKey.ts";
import {
  generateSupplierApiKeyRaw,
  hashSupplierApiKey,
} from "../utils/supplierApiKeyCrypto.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseScopes(raw: unknown): SupplierApiKeyScope[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_api_key_scopes",
      "At least one scope is required.",
    );
  }
  const scopes: SupplierApiKeyScope[] = [];
  for (const s of raw) {
    const v = String(s).trim() as SupplierApiKeyScope;
    if (!SUPPLIER_API_KEY_SCOPES.includes(v)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_api_key_scope",
        `Invalid scope: ${s}`,
      );
    }
    scopes.push(v);
  }
  return [...new Set(scopes)];
}

export class SupplierApiKeyService {
  constructor(
    private readonly keyRepo: SupplierApiKeyRepository = supplierApiKeyRepository,
    private readonly supplierTenantRepo: SupplierTenantRepository =
      supplierTenantRepository,
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
  ) {}

  private async assertActiveSupplier(actor: SupplierActor, required: "supplier.catalog.read" | "supplier.catalog.manage"): Promise<void> {
    requireSupplierCapability(actor, required);
    const profile = await this.supplierTenantRepo.findByTenantId(
      actor.supplierTenantId,
    );
    if (!profile || profile.status !== "active") {
      throw PrescriptionServiceError.forbidden(
        "supplier_tenant_not_active",
        "Supplier workspace is not active.",
      );
    }
  }

  async listKeys(actor: SupplierActor): Promise<{ items: SupplierApiKeyRecord[] }> {
    await this.assertActiveSupplier(actor, "supplier.catalog.read");
    const items = await this.keyRepo.listForSupplier(actor.supplierTenantId);
    return { items };
  }

  async createKey(
    actor: SupplierActor,
    body: { name: string; scopes: unknown },
  ): Promise<{ key: SupplierApiKeyRecord; apiKey: string }> {
    await this.assertActiveSupplier(actor, "supplier.catalog.manage");
    const name = body.name?.trim();
    if (!name) {
      throw PrescriptionServiceError.badRequest(
        "invalid_api_key_name",
        "name is required.",
      );
    }
    const scopes = parseScopes(body.scopes);
    const raw = generateSupplierApiKeyRaw();
    const apiKeyHash = await hashSupplierApiKey(raw);
    const keyPrefix = raw.slice(0, Math.min(raw.length, 12));
    const key = await this.keyRepo.create({
      supplierTenantId: actor.supplierTenantId,
      name,
      keyPrefix,
      apiKeyHash,
      scopes,
      createdByUserId: actor.userId,
    });
    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: actor.supplierTenantId,
      actorTenantId: actor.supplierTenantId,
      actorRole: actor.role,
      action: "create",
      resourceType: "SupplierApiKey",
      resourceId: key.id,
      purpose: "supplier_api_key.created",
      outcome: "success",
      metadata: { scopes: key.scopes, keyPrefix: key.keyPrefix },
    });
    return { key, apiKey: raw };
  }

  async revokeKey(
    actor: SupplierActor,
    keyIdRaw: string,
  ): Promise<SupplierApiKeyRecord> {
    await this.assertActiveSupplier(actor, "supplier.catalog.manage");
    const keyId = keyIdRaw.trim();
    if (!UUID_RE.test(keyId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_api_key_id",
        "API key id must be a UUID.",
      );
    }
    const revoked = await this.keyRepo.revoke(keyId, actor.supplierTenantId);
    if (!revoked) {
      throw PrescriptionServiceError.notFound(
        "api_key_not_found",
        "API key does not exist or is already revoked.",
      );
    }
    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: actor.supplierTenantId,
      actorTenantId: actor.supplierTenantId,
      actorRole: actor.role,
      action: "update",
      resourceType: "SupplierApiKey",
      resourceId: revoked.id,
      purpose: "supplier_api_key.revoked",
      outcome: "success",
      metadata: { keyPrefix: revoked.keyPrefix },
    });
    return revoked;
  }
}

export const supplierApiKeyService = new SupplierApiKeyService();
