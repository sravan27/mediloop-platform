/**
 * B2B supplier catalogue batch import (JSON) — idempotent upsert by supplier SKU.
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { withTransaction } from "../../../shared/services/transaction.ts";
import { requireSupplierCapability } from "../authorization/supplierAuthorization.ts";
import {
  assertB2bCatalogueVisibility,
  assertNotPublicMarketplacePublishable,
  parseProductStatus,
  parseRegulationType,
} from "../compliance/supplierProductCompliance.ts";
import {
  B2bSupplierProductRepository,
  b2bSupplierProductRepository,
} from "../repositories/b2bSupplierProductRepository.ts";
import { SupplierTenantRepository, supplierTenantRepository } from "../repositories/supplierTenantRepository.ts";
import type { CatalogImportBatchInput, CatalogImportNormalizedRow, CatalogImportStats } from "../types/catalogImport.ts";
import type { B2bProductAvailabilityStatus, B2bSupplierProductStatus, ProductRegulationType } from "../types/b2bSupplierProduct.ts";
import { hashSupplierApiKey } from "../utils/supplierApiKeyCrypto.ts";
import type { SupplierActor } from "../types/supplierActor.ts";
import {
  deriveAvailabilityStatusFromQuantity,
  parseAvailableQuantity,
} from "./supplierMarketplaceAvailability.ts";
import {
  SupplierMarketplaceStockSyncService,
  supplierMarketplaceStockSyncService,
} from "./supplierMarketplaceStockSyncService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PRODUCT_TYPES = new Set([
  "medication",
  "otc",
  "parapharmacy",
  "cosmetic",
  "wearable",
  "medical_device",
  "other",
]);

const PRODUCT_TYPE_TO_REGULATORY: Record<string, ProductRegulationType> = {
  medication: "pharmacy_only",
  otc: "otc",
  parapharmacy: "parapharmacy",
  cosmetic: "cosmetic",
  wearable: "wearable",
  medical_device: "medical_device",
  other: "other",
};

export interface CatalogImportPrincipal {
  supplierTenantId: string;
  userId: string | null;
  membershipId: string | null;
  role: string;
  authMode: "session" | "api_key";
  apiKeyId?: string;
}

async function fingerprintRow(
  row: Omit<CatalogImportNormalizedRow, "contentFingerprint">,
): Promise<string> {
  const stable = JSON.stringify({
    supplierSku: row.supplierSku,
    displayName: row.displayName,
    description: row.description,
    brand: row.brand,
    category: row.category,
    subcategory: row.subcategory,
    productType: row.productType,
    ean: row.ean,
    cip13: row.cip13,
    unitPrice: row.unitPrice,
    currency: row.currency,
    minimumOrderQuantity: row.minimumOrderQuantity,
    packSize: row.packSize,
    availableQuantity: row.availableQuantity,
    leadTimeDays: row.leadTimeDays,
    imagesJson: row.imagesJson,
    status: row.status,
    medicationCatalogId: row.medicationCatalogId,
    regulatoryType: row.regulatoryType,
  });
  return await hashSupplierApiKey(stable);
}

function deriveImportAvailabilityStatus(
  availableQuantity: number | null,
): B2bProductAvailabilityStatus {
  return deriveAvailabilityStatusFromQuantity(availableQuantity) ?? "available";
}

export class SupplierCatalogImportService {
  constructor(
    private readonly productRepo: B2bSupplierProductRepository =
      b2bSupplierProductRepository,
    private readonly supplierTenantRepo: SupplierTenantRepository =
      supplierTenantRepository,
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: typeof withTransaction = withTransaction,
    private readonly stockSync: SupplierMarketplaceStockSyncService =
      supplierMarketplaceStockSyncService,
  ) {}

  private async assertActiveSupplierTenant(supplierTenantId: string): Promise<void> {
    const profile = await this.supplierTenantRepo.findByTenantId(supplierTenantId);
    if (!profile) {
      throw PrescriptionServiceError.notFound(
        "supplier_tenant_not_found",
        "Supplier workspace does not exist.",
      );
    }
    if (profile.status !== "active") {
      throw PrescriptionServiceError.forbidden(
        "supplier_tenant_not_active",
        `Supplier workspace is "${profile.status}" and cannot import catalogue rows.`,
      );
    }
  }

  normalizeRow(
    raw: CatalogImportBatchInput["items"][number],
    index: number,
  ): Omit<CatalogImportNormalizedRow, "contentFingerprint"> {
    const sku = raw.supplierSku?.trim();
    const title = raw.title?.trim();
    const category = raw.category?.trim();
    if (!sku) {
      throw PrescriptionServiceError.badRequest(
        "invalid_supplier_sku",
        `Row ${index}: supplierSku is required.`,
      );
    }
    if (!title) {
      throw PrescriptionServiceError.badRequest(
        "invalid_title",
        `Row ${index}: title is required.`,
      );
    }
    if (!category) {
      throw PrescriptionServiceError.badRequest(
        "invalid_category",
        `Row ${index}: category is required.`,
      );
    }
    const productType = raw.productType?.trim().toLowerCase();
    if (!productType || !PRODUCT_TYPES.has(productType)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_product_type",
        `Row ${index}: productType must be one of: ${
          [...PRODUCT_TYPES].join(", ")
        }.`,
      );
    }

    const cents = Number(raw.unitPriceCents);
    if (!Number.isFinite(cents) || cents <= 0) {
      throw PrescriptionServiceError.badRequest(
        "invalid_unit_price",
        `Row ${index}: unitPriceCents must be a positive integer.`,
      );
    }

    const currency = (raw.currency?.trim() || "EUR").toUpperCase().slice(0, 3);
    if (currency !== "EUR") {
      throw PrescriptionServiceError.badRequest(
        "invalid_currency",
        `Row ${index}: only EUR is supported for supplier catalogue import.`,
      );
    }

    const regulatoryType = raw.regulatoryType?.trim()
      ? parseRegulationType(raw.regulatoryType)
      : PRODUCT_TYPE_TO_REGULATORY[productType]!;

    assertNotPublicMarketplacePublishable({
      regulatoryType,
      marketplaceVisible: false,
    });
    assertB2bCatalogueVisibility(undefined);

    const status: B2bSupplierProductStatus = raw.status?.trim()
      ? parseProductStatus(raw.status)
      : "draft";

    let medicationCatalogId: string | null = null;
    if (raw.medicationCatalogId?.trim()) {
      const id = raw.medicationCatalogId.trim();
      if (!UUID_RE.test(id)) {
        throw PrescriptionServiceError.badRequest(
          "invalid_medication_catalog_id",
          `Row ${index}: medicationCatalogId must be a UUID.`,
        );
      }
      medicationCatalogId = id;
    }

    const availableQuantity = raw.availableQuantity != null
      ? Number(raw.availableQuantity)
      : null;
    if (availableQuantity != null && (!Number.isFinite(availableQuantity) ||
        availableQuantity < 0)
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_available_quantity",
        `Row ${index}: availableQuantity must be non-negative.`,
      );
    }

    const leadTimeDays = raw.leadTimeDays != null
      ? Number(raw.leadTimeDays)
      : null;
    if (leadTimeDays != null && (!Number.isInteger(leadTimeDays) || leadTimeDays < 0)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_lead_time",
        `Row ${index}: leadTimeDays must be a non-negative integer.`,
      );
    }

    const rowBase = {
      supplierSku: sku,
      displayName: title,
      description: raw.description?.trim() || null,
      brand: raw.brand?.trim() || null,
      category,
      subcategory: raw.subcategory?.trim() || null,
      productType,
      ean: raw.ean?.trim() || null,
      cip13: raw.cip13?.trim() || null,
      unitPrice: (cents / 100).toFixed(4),
      currency,
      minimumOrderQuantity: Math.max(1, raw.minimumOrderQuantity ?? 1),
      packSize: Math.max(1, raw.packSize ?? 1),
      availableQuantity,
      leadTimeDays,
      imagesJson: Array.isArray(raw.images) ? raw.images : null,
      status,
      medicationCatalogId,
      regulatoryType,
    };

    return rowBase;
  }

  async importBatch(
    principal: CatalogImportPrincipal,
    body: CatalogImportBatchInput,
  ): Promise<CatalogImportStats> {
    if (principal.authMode === "session") {
      const actor: SupplierActor = {
        userId: principal.userId!,
        role: principal.role,
        supplierTenantId: principal.supplierTenantId,
        membershipId: principal.membershipId!,
      };
      requireSupplierCapability(actor, "supplier.catalog.import");
    }

    await this.assertActiveSupplierTenant(principal.supplierTenantId);

    const items = body.items ?? [];
    if (!Array.isArray(items) || items.length === 0) {
      throw PrescriptionServiceError.badRequest(
        "empty_import_batch",
        "Import batch must include at least one item.",
      );
    }
    if (items.length > 500) {
      throw PrescriptionServiceError.badRequest(
        "import_batch_too_large",
        "Import batch cannot exceed 500 items per request.",
      );
    }

    const stats: CatalogImportStats = {
      inserted: 0,
      updated: 0,
      skipped: 0,
      rejected: 0,
      errors: [],
    };

    return await this.txRunner(async (runner) => {
      for (let index = 0; index < items.length; index++) {
        const raw = items[index]!;
        try {
          const partial = this.normalizeRow(raw, index);
          const fingerprint = await fingerprintRow(partial);
          const row: CatalogImportNormalizedRow = {
            ...partial,
            contentFingerprint: fingerprint,
          };

          const existing = await this.productRepo.findBySkuForSupplier(
            principal.supplierTenantId,
            row.supplierSku,
            runner,
          );

          if (existing?.contentFingerprint === fingerprint) {
            stats.skipped++;
            continue;
          }

          const upserted = await this.productRepo.upsertFromImport({
            supplierTenantId: principal.supplierTenantId,
            supplierSku: row.supplierSku,
            displayName: row.displayName,
            description: row.description,
            brand: row.brand,
            category: row.category,
            subcategory: row.subcategory,
            productType: row.productType,
            ean: row.ean,
            cip13: row.cip13,
            unitPrice: row.unitPrice,
            currency: row.currency,
            minimumOrderQuantity: row.minimumOrderQuantity,
            packSize: row.packSize,
            availableQuantity: row.availableQuantity,
            leadTimeDays: row.leadTimeDays,
            imagesJson: row.imagesJson,
            availabilityStatus: deriveImportAvailabilityStatus(row.availableQuantity),
            regulatoryType: row.regulatoryType as ProductRegulationType,
            status: row.status,
            medicationCatalogId: row.medicationCatalogId,
            contentFingerprint: fingerprint,
          }, runner);

          const previousStock = existing
            ? {
              availableQuantity: parseAvailableQuantity(
                existing.availableQuantity,
              ),
              availabilityStatus: existing.availabilityStatus,
            }
            : null;

          const stockTouched = !existing ||
            existing.availableQuantity !==
              (row.availableQuantity == null
                ? null
                : String(row.availableQuantity)) ||
            existing.availabilityStatus !==
              deriveImportAvailabilityStatus(row.availableQuantity);

          if (stockTouched) {
            await this.stockSync.syncAfterCatalogStockChange(
              {
                catalogItemId: upserted.id,
                supplierTenantId: principal.supplierTenantId,
                previous: previousStock,
              },
              runner,
            );
          }

          if (existing) {
            stats.updated++;
          } else {
            stats.inserted++;
          }

          await this.auditFn(
            {
              actorUserId: principal.userId ?? "system:supplier_api_key",
              tenantId: principal.supplierTenantId,
              actorTenantId: principal.supplierTenantId,
              actorRole: principal.role,
              action: existing ? "update" : "create",
              resourceType: "B2bSupplierProduct",
              resourceId: upserted.id,
              purpose: "supplier_catalog.item_upserted",
              outcome: "success",
              metadata: {
                supplierSku: row.supplierSku,
                authMode: principal.authMode,
                importIndex: index,
              },
            },
            { runner, propagateErrors: true },
          );
        } catch (e) {
          stats.rejected++;
          const err = e instanceof PrescriptionServiceError
            ? e
            : PrescriptionServiceError.badRequest(
              "import_row_rejected",
              e instanceof Error ? e.message : String(e),
            );
          stats.errors.push({
            index,
            supplierSku: raw.supplierSku?.trim() ?? null,
            code: err.code,
            message: err.message,
          });
        }
      }

      await this.outbox.appendEvent(
        {
          eventType: "supplier_catalog.imported",
          aggregateType: "supplier_order",
          aggregateId: principal.supplierTenantId,
          tenantId: principal.supplierTenantId,
          payload: {
            ...stats,
            authMode: principal.authMode,
            apiKeyId: principal.apiKeyId ?? null,
          },
          metadata: { itemCount: items.length },
        },
        runner,
      );

      return stats;
    });
  }
}

export const supplierCatalogImportService = new SupplierCatalogImportService();
