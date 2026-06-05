/**
 * PR-18 — Supplier webhook endpoint management (seller workspace).
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  MarketplaceSupplierWebhookRepository,
  marketplaceSupplierWebhookRepository,
} from "../repositories/marketplaceSupplierWebhookRepository.ts";
import type { MarketplaceSellerActor } from "../types/sellerFulfilment.ts";
import {
  SUPPLIER_WEBHOOK_EVENT_TYPES,
  type SupplierWebhookEndpointRecord,
  type SupplierWebhookEventType,
} from "../types/supplierDeveloper.ts";
import {
  generateWebhookSecretRaw,
  hashWebhookSecret,
  verifyWebhookUrl,
} from "../utils/supplierWebhookCrypto.ts";
import { encryptWebhookSecret } from "../utils/webhookSecretStorage.ts";
import { marketplaceSupplierWebhookEmitter } from "./marketplaceSupplierWebhookEmitter.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseEventTypes(raw: unknown): SupplierWebhookEventType[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_event_types",
      "At least one event type is required.",
    );
  }
  const types: SupplierWebhookEventType[] = [];
  for (const t of raw) {
    const v = String(t).trim() as SupplierWebhookEventType;
    if (!SUPPLIER_WEBHOOK_EVENT_TYPES.includes(v)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_event_type",
        `Invalid event type: ${t}`,
      );
    }
    types.push(v);
  }
  return [...new Set(types)];
}

function assertSupplierSeller(actor: MarketplaceSellerActor): void {
  if (actor.tenantType !== "supplier") {
    throw PrescriptionServiceError.forbidden(
      "supplier_workspace_required",
      "Supplier workspace is required to manage webhooks.",
    );
  }
}

function requireHttps(): boolean {
  const env = (Deno.env.get("NODE_ENV") ?? Deno.env.get("ENVIRONMENT") ?? "")
    .toLowerCase();
  return env === "production" || env === "prod";
}

export class MarketplaceSupplierWebhookService {
  constructor(
    private readonly repo: MarketplaceSupplierWebhookRepository =
      marketplaceSupplierWebhookRepository,
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
  ) {}

  async listEndpoints(
    actor: MarketplaceSellerActor,
  ): Promise<{ items: SupplierWebhookEndpointRecord[] }> {
    assertSupplierSeller(actor);
    const items = await this.repo.listEndpoints(actor.tenantId);
    return { items };
  }

  async createEndpoint(
    actor: MarketplaceSellerActor,
    body: {
      url: string;
      description?: string | null;
      eventTypes: unknown;
    },
  ): Promise<{ endpoint: SupplierWebhookEndpointRecord; secret: string }> {
    assertSupplierSeller(actor);
    const url = body.url?.trim();
    if (!url) {
      throw PrescriptionServiceError.badRequest(
        "invalid_webhook_url",
        "url is required.",
      );
    }
    try {
      verifyWebhookUrl(url, requireHttps());
    } catch (e) {
      throw PrescriptionServiceError.badRequest(
        "invalid_webhook_url",
        e instanceof Error ? e.message : String(e),
      );
    }
    const eventTypes = parseEventTypes(body.eventTypes);
    const secret = generateWebhookSecretRaw();
    const secretHash = await hashWebhookSecret(secret);
    const secretCiphertext = await encryptWebhookSecret(secret);
    const endpoint = await this.repo.createEndpoint({
      sellerTenantId: actor.tenantId,
      url,
      description: body.description?.trim() || null,
      eventTypes,
      secretHash,
      secretCiphertext,
    });
    await this.auditFn({
      actorUserId: actor.userId,
      tenantId: actor.tenantId,
      actorTenantId: actor.tenantId,
      actorRole: actor.role,
      action: "create",
      resourceType: "MarketplaceSupplierWebhookEndpoint",
      resourceId: endpoint.id,
      purpose: "marketplace_supplier_webhook.created",
      outcome: "success",
      metadata: { eventTypes: endpoint.eventTypes, url: endpoint.url },
    });
    return { endpoint, secret };
  }

  async updateEndpoint(
    actor: MarketplaceSellerActor,
    endpointIdRaw: string,
    body: {
      url?: string;
      description?: string | null;
      eventTypes?: unknown;
      status?: string;
    },
  ): Promise<SupplierWebhookEndpointRecord> {
    assertSupplierSeller(actor);
    const endpointId = endpointIdRaw.trim();
    if (!UUID_RE.test(endpointId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_endpoint_id",
        "endpoint id must be a UUID.",
      );
    }
    const patch: {
      url?: string;
      description?: string | null;
      eventTypes?: SupplierWebhookEventType[];
      status?: "active" | "disabled";
    } = {};
    if (body.url != null) {
      const url = body.url.trim();
      try {
        verifyWebhookUrl(url, requireHttps());
      } catch (e) {
        throw PrescriptionServiceError.badRequest(
          "invalid_webhook_url",
          e instanceof Error ? e.message : String(e),
        );
      }
      patch.url = url;
    }
    if (body.description !== undefined) {
      patch.description = body.description?.trim() || null;
    }
    if (body.eventTypes != null) {
      patch.eventTypes = parseEventTypes(body.eventTypes);
    }
    if (body.status != null) {
      const status = body.status.trim();
      if (status !== "active" && status !== "disabled") {
        throw PrescriptionServiceError.badRequest(
          "invalid_webhook_status",
          "status must be active or disabled.",
        );
      }
      patch.status = status;
    }
    const updated = await this.repo.updateEndpoint(
      endpointId,
      actor.tenantId,
      patch,
    );
    if (!updated) {
      throw PrescriptionServiceError.notFound(
        "webhook_endpoint_not_found",
        "Webhook endpoint does not exist.",
      );
    }
    return updated;
  }

  async deleteEndpoint(
    actor: MarketplaceSellerActor,
    endpointIdRaw: string,
  ): Promise<void> {
    assertSupplierSeller(actor);
    const endpointId = endpointIdRaw.trim();
    if (!UUID_RE.test(endpointId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_endpoint_id",
        "endpoint id must be a UUID.",
      );
    }
    const deleted = await this.repo.deleteEndpoint(endpointId, actor.tenantId);
    if (!deleted) {
      throw PrescriptionServiceError.notFound(
        "webhook_endpoint_not_found",
        "Webhook endpoint does not exist.",
      );
    }
  }

  async testEndpoint(
    actor: MarketplaceSellerActor,
    endpointIdRaw: string,
  ): Promise<{ deliveryId: string }> {
    assertSupplierSeller(actor);
    const endpointId = endpointIdRaw.trim();
    if (!UUID_RE.test(endpointId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_endpoint_id",
        "endpoint id must be a UUID.",
      );
    }
    const endpoint = await this.repo.findEndpoint(endpointId, actor.tenantId);
    if (!endpoint) {
      throw PrescriptionServiceError.notFound(
        "webhook_endpoint_not_found",
        "Webhook endpoint does not exist.",
      );
    }
    if (endpoint.status !== "active") {
      throw PrescriptionServiceError.conflict(
        "webhook_endpoint_disabled",
        "Cannot send test event to a disabled endpoint.",
      );
    }
    // Synthetic payload only — no order, buyer, clinical, or payout fields.
    const deliveryId = await marketplaceSupplierWebhookEmitter.enqueueForEndpoint(
      endpoint.id,
      actor.tenantId,
      "marketplace.order.paid",
      {
        test: true,
        message: "Mediloop webhook test delivery",
        sellerTenantId: actor.tenantId,
      },
    );
    return { deliveryId };
  }
}

export const marketplaceSupplierWebhookService =
  new MarketplaceSupplierWebhookService();
