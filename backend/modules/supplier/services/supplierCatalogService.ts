/**
 * B2B supplier catalogue — Track A P4.
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { withTransaction } from "../../../shared/services/transaction.ts";
import { requireSupplierCapability } from "../authorization/supplierAuthorization.ts";
import {
  assertB2bCatalogueVisibility,
  assertNotPublicMarketplacePublishable,
  parseAvailabilityStatus,
  parseProductStatus,
  parseRegulationType,
  toSanitizedProduct,
} from "../compliance/supplierProductCompliance.ts";
import {
  B2bSupplierProductRepository,
  b2bSupplierProductRepository,
} from "../repositories/b2bSupplierProductRepository.ts";
import { SupplierTenantRepository, supplierTenantRepository } from "../repositories/supplierTenantRepository.ts";
import {
  deriveAvailabilityStatusFromQuantity,
  parseAvailableQuantity,
} from "./supplierMarketplaceAvailability.ts";
import {
  SupplierMarketplaceStockSyncService,
  supplierMarketplaceStockSyncService,
} from "./supplierMarketplaceStockSyncService.ts";
import type { SupplierActor } from "../types/supplierActor.ts";
import type {
  B2bProductAvailabilityStatus,
  B2bSupplierProductStatus,
  SanitizedB2bSupplierProduct,
} from "../types/b2bSupplierProduct.ts";
import { B2B_PRODUCT_STATUSES } from "../types/b2bSupplierProduct.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseUuid(id: string, code: string, message: string): string {
  const trimmed = id.trim();
  if (!UUID_RE.test(trimmed)) {
    throw PrescriptionServiceError.badRequest(code, message);
  }
  return trimmed;
}

function parseUnitPrice(raw: unknown): string {
  if (raw == null || raw === "") {
    throw PrescriptionServiceError.badRequest(
      "invalid_unit_price",
      "unit_price is required.",
    );
  }
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_unit_price",
      "unit_price must be a non-negative number.",
    );
  }
  return n.toFixed(4);
}

export interface CreateB2bProductBody {
  supplierSku: string;
  displayName: string;
  description?: string | null;
  unitPrice: number | string;
  currency?: string;
  minimumOrderQuantity?: number;
  packSize?: number;
  availableQuantity?: number | null;
  availabilityStatus?: string;
  regulatoryType: string;
  status?: string;
  medicationCatalogId?: string | null;
  visibility?: string;
  marketplaceVisible?: boolean;
}

export interface UpdateB2bProductBody extends Partial<CreateB2bProductBody> {}

export class SupplierCatalogService {
  constructor(
    private readonly productRepo: B2bSupplierProductRepository =
      b2bSupplierProductRepository,
    private readonly supplierTenantRepo: SupplierTenantRepository =
      supplierTenantRepository,
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: typeof withTransaction = withTransaction,
    private readonly stockSync: SupplierMarketplaceStockSyncService =
      supplierMarketplaceStockSyncService,
  ) {}

  private async assertActiveSupplierTenantOnly(
    supplierTenantId: string,
  ): Promise<void> {
    const profile = await this.supplierTenantRepo.findByTenantId(
      supplierTenantId,
    );
    if (!profile) {
      throw PrescriptionServiceError.notFound(
        "supplier_tenant_not_found",
        "Supplier workspace does not exist.",
      );
    }
    if (profile.status !== "active") {
      throw PrescriptionServiceError.forbidden(
        "supplier_tenant_not_active",
        `Supplier workspace is "${profile.status}" and cannot access the catalogue.`,
        { status: profile.status },
      );
    }
  }

  private async assertActiveSupplier(
    actor: SupplierActor,
    capability: "supplier.catalog.read" | "supplier.catalog.manage",
  ): Promise<void> {
    requireSupplierCapability(actor, capability);
    await this.assertActiveSupplierTenantOnly(actor.supplierTenantId);
  }

  /** PR-18 — Machine API key catalog read (scope validated at route layer). */
  async listProductsForApiKey(
    supplierTenantId: string,
    query: {
      status?: string | null;
      availabilityStatus?: string | null;
      limit?: number | string | null;
      offset?: number | string | null;
    } = {},
  ): Promise<{ items: SanitizedB2bSupplierProduct[] }> {
    await this.assertActiveSupplierTenantOnly(supplierTenantId);
    const status = query.status?.trim()
      ? parseProductStatus(query.status)
      : null;
    const availabilityStatus = query.availabilityStatus?.trim()
      ? parseAvailabilityStatus(query.availabilityStatus)
      : null;
    const limit = query.limit != null ? Number(query.limit) : 100;
    const offset = query.offset != null ? Number(query.offset) : 0;
    const rows = await this.productRepo.listForSupplier(
      supplierTenantId,
      { status, availabilityStatus, limit, offset },
    );
    return { items: rows.map(toSanitizedProduct) };
  }

  /** PR-18 — Machine API key catalog write (scope validated at route layer). */
  async updateProductForApiKey(
    supplierTenantId: string,
    productIdRaw: string,
    body: UpdateB2bProductBody,
  ): Promise<SanitizedB2bSupplierProduct> {
    await this.assertActiveSupplierTenantOnly(supplierTenantId);
    const actor: SupplierActor = {
      userId: "system:marketplace_supplier_api_key",
      role: "supplier_api_key",
      supplierTenantId,
      membershipId: "system",
    };
    return await this.updateProductForActor(actor, productIdRaw, body, {
      skipCapabilityCheck: true,
    });
  }

  private validateCreateBody(body: CreateB2bProductBody) {
    const sku = body.supplierSku?.trim();
    const name = body.displayName?.trim();
    if (!sku) {
      throw PrescriptionServiceError.badRequest(
        "invalid_supplier_sku",
        "supplier_sku is required.",
      );
    }
    if (!name) {
      throw PrescriptionServiceError.badRequest(
        "invalid_display_name",
        "display_name is required.",
      );
    }
    const regulatoryType = parseRegulationType(body.regulatoryType);
    assertNotPublicMarketplacePublishable({
      regulatoryType,
      visibility: body.visibility,
      marketplaceVisible: body.marketplaceVisible,
    });
    assertB2bCatalogueVisibility(body.visibility);

    const status = body.status
      ? parseProductStatus(body.status)
      : "draft";

    let availableQuantity: number | null = null;
    if (body.availableQuantity !== undefined && body.availableQuantity !== null) {
      const qty = Number(body.availableQuantity);
      if (!Number.isFinite(qty) || qty < 0) {
        throw PrescriptionServiceError.badRequest(
          "invalid_available_quantity",
          "availableQuantity must be non-negative.",
        );
      }
      availableQuantity = qty;
    }

    const derivedFromQty = deriveAvailabilityStatusFromQuantity(availableQuantity);
    const availabilityStatus = derivedFromQty ??
      (body.availabilityStatus
        ? parseAvailabilityStatus(body.availabilityStatus)
        : "available");

    const medicationCatalogId = body.medicationCatalogId?.trim()
      ? parseUuid(
        body.medicationCatalogId,
        "invalid_medication_catalog_id",
        "medication_catalog_id must be a UUID.",
      )
      : null;

    return {
      supplierSku: sku,
      displayName: name,
      description: body.description?.trim() || null,
      unitPrice: parseUnitPrice(body.unitPrice),
      currency: (body.currency?.trim() || "EUR").toUpperCase().slice(0, 3),
      minimumOrderQuantity: Math.max(1, body.minimumOrderQuantity ?? 1),
      packSize: Math.max(1, body.packSize ?? 1),
      availableQuantity,
      availabilityStatus,
      regulatoryType,
      status,
      medicationCatalogId,
    };
  }

  private stockSnapshotFromProduct(
    row: {
      availableQuantity?: string | number | null;
      availabilityStatus: B2bProductAvailabilityStatus;
    },
  ) {
    return {
      availableQuantity: parseAvailableQuantity(row.availableQuantity),
      availabilityStatus: row.availabilityStatus,
    };
  }

  async listProducts(
    actor: SupplierActor,
    query: {
      status?: string | null;
      availabilityStatus?: string | null;
      limit?: number | string | null;
      offset?: number | string | null;
    } = {},
  ): Promise<{ items: SanitizedB2bSupplierProduct[] }> {
    await this.assertActiveSupplier(actor, "supplier.catalog.read");

    const status = query.status?.trim()
      ? parseProductStatus(query.status)
      : null;
    const availabilityStatus = query.availabilityStatus?.trim()
      ? parseAvailabilityStatus(query.availabilityStatus)
      : null;
    const limit = query.limit != null ? Number(query.limit) : 100;
    const offset = query.offset != null ? Number(query.offset) : 0;

    const rows = await this.productRepo.listForSupplier(
      actor.supplierTenantId,
      { status, availabilityStatus, limit, offset },
    );
    return { items: rows.map(toSanitizedProduct) };
  }

  async getProduct(
    actor: SupplierActor,
    productIdRaw: string,
  ): Promise<SanitizedB2bSupplierProduct> {
    await this.assertActiveSupplier(actor, "supplier.catalog.read");
    const productId = parseUuid(
      productIdRaw,
      "invalid_product_id",
      "Product id must be a UUID.",
    );
    const row = await this.productRepo.findByIdForSupplier(
      productId,
      actor.supplierTenantId,
    );
    if (!row) {
      throw PrescriptionServiceError.notFound(
        "supplier_product_not_found",
        "Catalogue product does not exist.",
      );
    }
    return toSanitizedProduct(row);
  }

  async createProduct(
    actor: SupplierActor,
    body: CreateB2bProductBody,
  ): Promise<SanitizedB2bSupplierProduct> {
    await this.assertActiveSupplier(actor, "supplier.catalog.manage");
    const input = this.validateCreateBody(body);

    return await this.txRunner(async (runner) => {
      let created;
      try {
        created = await this.productRepo.create(
          {
            supplierTenantId: actor.supplierTenantId,
            ...input,
          },
          runner,
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes("b2b_supplier_products_supplier_tenant_id_supplier_sku")) {
          throw PrescriptionServiceError.conflict(
            "duplicate_supplier_sku",
            "A product with this supplier_sku already exists.",
          );
        }
        throw e;
      }

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.supplierTenantId,
          actorTenantId: actor.supplierTenantId,
          actorRole: actor.role,
          action: "create",
          resourceType: "B2bSupplierProduct",
          resourceId: created.id,
          purpose: "supplier.catalog_product_created",
          outcome: "success",
          metadata: {
            supplierSku: created.supplierSku,
            regulatoryType: created.regulatoryType,
            status: created.status,
          },
        },
        { runner, propagateErrors: true },
      );

      return toSanitizedProduct(created);
    });
  }

  async updateProduct(
    actor: SupplierActor,
    productIdRaw: string,
    body: UpdateB2bProductBody,
  ): Promise<SanitizedB2bSupplierProduct> {
    return await this.updateProductForActor(actor, productIdRaw, body);
  }

  private async updateProductCore(
    actor: SupplierActor,
    productIdRaw: string,
    body: UpdateB2bProductBody,
  ): Promise<SanitizedB2bSupplierProduct> {
    const productId = parseUuid(
      productIdRaw,
      "invalid_product_id",
      "Product id must be a UUID.",
    );

    const existing = await this.productRepo.findByIdForSupplier(
      productId,
      actor.supplierTenantId,
    );
    if (!existing) {
      throw PrescriptionServiceError.notFound(
        "supplier_product_not_found",
        "Catalogue product does not exist.",
      );
    }

    if (body.visibility != null || body.marketplaceVisible != null) {
      const regulatoryType = body.regulatoryType
        ? parseRegulationType(body.regulatoryType)
        : existing.regulatoryType;
      assertNotPublicMarketplacePublishable({
        regulatoryType,
        visibility: body.visibility,
        marketplaceVisible: body.marketplaceVisible,
      });
    }

    const patch: Parameters<B2bSupplierProductRepository["update"]>[2] = {};

    if (body.supplierSku !== undefined) {
      const sku = body.supplierSku.trim();
      if (!sku) {
        throw PrescriptionServiceError.badRequest(
          "invalid_supplier_sku",
          "supplier_sku cannot be empty.",
        );
      }
      patch.supplierSku = sku;
    }
    if (body.displayName !== undefined) {
      const name = body.displayName.trim();
      if (!name) {
        throw PrescriptionServiceError.badRequest(
          "invalid_display_name",
          "display_name cannot be empty.",
        );
      }
      patch.displayName = name;
    }
    if (body.description !== undefined) {
      patch.description = body.description?.trim() || null;
    }
    if (body.unitPrice !== undefined) {
      patch.unitPrice = parseUnitPrice(body.unitPrice);
    }
    if (body.currency !== undefined) {
      patch.currency = body.currency.trim().toUpperCase().slice(0, 3);
    }
    if (body.minimumOrderQuantity !== undefined) {
      patch.minimumOrderQuantity = Math.max(1, body.minimumOrderQuantity);
    }
    if (body.packSize !== undefined) {
      patch.packSize = Math.max(1, body.packSize);
    }
    const previousStock = this.stockSnapshotFromProduct(existing);

    if (body.availableQuantity !== undefined) {
      if (body.availableQuantity === null) {
        patch.availableQuantity = null;
      } else {
        const qty = Number(body.availableQuantity);
        if (!Number.isFinite(qty) || qty < 0) {
          throw PrescriptionServiceError.badRequest(
            "invalid_available_quantity",
            "availableQuantity must be non-negative.",
          );
        }
        patch.availableQuantity = qty;
      }
      const derived = deriveAvailabilityStatusFromQuantity(
        body.availableQuantity === null ? null : Number(body.availableQuantity),
      );
      if (derived) patch.availabilityStatus = derived;
    } else if (body.availabilityStatus !== undefined) {
      patch.availabilityStatus = parseAvailabilityStatus(
        body.availabilityStatus,
      );
    }
    if (body.regulatoryType !== undefined) {
      const regulatoryType = parseRegulationType(body.regulatoryType);
      assertNotPublicMarketplacePublishable({ regulatoryType });
      patch.regulatoryType = regulatoryType;
    }
    if (body.status !== undefined) {
      patch.status = parseProductStatus(body.status);
    }
    if (body.medicationCatalogId !== undefined) {
      patch.medicationCatalogId = body.medicationCatalogId?.trim()
        ? parseUuid(
          body.medicationCatalogId,
          "invalid_medication_catalog_id",
          "medication_catalog_id must be a UUID.",
        )
        : null;
    }

    return await this.txRunner(async (runner) => {
      let updated;
      try {
        updated = await this.productRepo.update(
          productId,
          actor.supplierTenantId,
          patch,
          runner,
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes("b2b_supplier_products_supplier_tenant_id_supplier_sku")) {
          throw PrescriptionServiceError.conflict(
            "duplicate_supplier_sku",
            "A product with this supplier_sku already exists.",
          );
        }
        throw e;
      }
      if (!updated) {
        throw PrescriptionServiceError.notFound(
          "supplier_product_not_found",
          "Catalogue product does not exist.",
        );
      }

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.supplierTenantId,
          actorTenantId: actor.supplierTenantId,
          actorRole: actor.role,
          action: "update",
          resourceType: "B2bSupplierProduct",
          resourceId: updated.id,
          purpose: "supplier.catalog_product_updated",
          outcome: "success",
          metadata: { status: updated.status, supplierSku: updated.supplierSku },
        },
        { runner, propagateErrors: true },
      );

      if (
        body.availableQuantity !== undefined ||
        body.availabilityStatus !== undefined
      ) {
        await this.stockSync.syncAfterCatalogStockChange(
          {
            catalogItemId: updated.id,
            supplierTenantId: actor.supplierTenantId,
            previous: previousStock,
          },
          runner,
        );
      }

      return toSanitizedProduct(updated);
    });
  }

  private async updateProductForActor(
    actor: SupplierActor,
    productIdRaw: string,
    body: UpdateB2bProductBody,
    options?: { skipCapabilityCheck?: boolean },
  ): Promise<SanitizedB2bSupplierProduct> {
    if (!options?.skipCapabilityCheck) {
      await this.assertActiveSupplier(actor, "supplier.catalog.manage");
    } else {
      await this.assertActiveSupplierTenantOnly(actor.supplierTenantId);
    }
    return await this.updateProductCore(actor, productIdRaw, body);
  }

  async activateProduct(
    actor: SupplierActor,
    productIdRaw: string,
  ): Promise<SanitizedB2bSupplierProduct> {
    return await this.updateProduct(actor, productIdRaw, { status: "active" });
  }

  async deactivateProduct(
    actor: SupplierActor,
    productIdRaw: string,
  ): Promise<SanitizedB2bSupplierProduct> {
    return await this.updateProduct(actor, productIdRaw, { status: "suspended" });
  }
}

export const supplierCatalogService = new SupplierCatalogService();

// Re-export status list for route validation
export { B2B_PRODUCT_STATUSES };
