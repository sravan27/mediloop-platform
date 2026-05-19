/**
 * Pharmacy stock — create / link from medication_catalog (databank).
 *
 * Private pharmacy inventory only. Does not create catalog_products or
 * supplier orders.
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import {
  MedicationCatalogRepository,
  type MedicationCatalogRow,
} from "../../medication/repositories/medicationCatalogRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { requirePharmacyCapability } from "../authorization/pharmacyAuthorization.ts";
import {
  PharmacyStockRepository,
} from "../repositories/pharmacyStockRepository.ts";
import { StockMovementRepository } from "../repositories/stockMovementRepository.ts";
import type {
  CreateStockFromMedicationCatalogBody,
  CreateStockFromMedicationCatalogResult,
  LinkStockToMedicationCatalogBody,
  LinkStockToMedicationCatalogResult,
  MedicationCatalogStockSummary,
  MedicationAvailabilityStatus,
  PharmacyStockItem,
} from "../types/index.ts";
import type { MedicationCodeSystem } from "../types/statuses.ts";
import { PrescriptionServiceError } from "./errors.ts";
import {
  LowStockDetectionService,
  lowStockDetectionService,
} from "./lowStockDetectionService.ts";
import type {
  PrescriptionActor,
  WithTransactionFn,
} from "./prescriptionService.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DEFAULT_REORDER_THRESHOLD = 5;

export class PharmacyStockCatalogService {
  constructor(
    private readonly stockRepo: PharmacyStockRepository = new PharmacyStockRepository(),
    private readonly catalogRepo: MedicationCatalogRepository =
      new MedicationCatalogRepository(),
    private readonly movementRepo: StockMovementRepository =
      new StockMovementRepository(),
    private readonly lowStockDetection: LowStockDetectionService =
      lowStockDetectionService,
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  async createFromMedicationCatalog(
    actor: PrescriptionActor,
    body: CreateStockFromMedicationCatalogBody,
  ): Promise<CreateStockFromMedicationCatalogResult> {
    requirePharmacyCapability(actor, "pharmacy.stock.adjust");

    const catalog = await this.resolveCatalog(body);
    if (!catalog.isActive) {
      throw PrescriptionServiceError.badRequest(
        "medication_catalog_inactive",
        "Medication catalog row is inactive.",
      );
    }

    const quantityAvailable = parseNonNegativeQuantity(
      body.quantityAvailable,
      "quantityAvailable",
      true,
    );
    const quantityReserved = parseNonNegativeQuantity(
      body.quantityReserved ?? 0,
      "quantityReserved",
      false,
    );
    const reorderThreshold = parseNonNegativeQuantity(
      body.reorderThreshold ?? DEFAULT_REORDER_THRESHOLD,
      "reorderThreshold",
      false,
    );
    const salePrice = parseOptionalPrice(body.salePrice);
    const batchNumber = normalizeOptionalText(body.batchNumber);
    const expiryDate = normalizeOptionalDate(body.expiryDate);
    const supplierReference = normalizeOptionalText(body.supplierReference);
    const locationCode = normalizeOptionalText(body.locationCode);

    assertExpiryAllowed(expiryDate, body.allowExpiredBatch === true);

    const duplicate = await this.stockRepo.findActiveByMedicationAndBatch(
      actor.tenantId,
      catalog.code,
      catalog.codeSystem,
      batchNumber,
    );
    if (duplicate) {
      throw PrescriptionServiceError.conflict(
        "duplicate_stock_batch",
        "An active stock row already exists for this medication and batch.",
        { existingStockItemId: duplicate.id },
      );
    }

    const availabilityStatus = resolveAvailabilityStatus(
      catalog,
      quantityAvailable,
      reorderThreshold,
    );
    const warnings = buildCatalogWarnings(catalog);
    const catalogSummary = toCatalogSummary(catalog);
    const medicationName = catalog.normalizedDisplayName ?? catalog.name;

    const result = await this.txRunner(async (runner: QueryRunner) => {
      const stockItem = await this.stockRepo.insertStockItem(
        {
          pharmacyTenantId: actor.tenantId,
          medicationCatalogId: catalog.id,
          medicationCode: catalog.code,
          medicationCodeSystem: catalog.codeSystem,
          medicationName,
          activeSubstance: catalog.activeSubstance,
          genericGroupCode: catalog.genericGroupCode,
          quantityAvailable,
          quantityReserved,
          reorderThreshold,
          availabilityStatus,
          supplierReference,
          expiryDate,
          batchNumber,
          salePrice,
        },
        runner,
      );

      const movement = await this.movementRepo.insertMovement(
        {
          pharmacyTenantId: actor.tenantId,
          stockItemId: stockItem.id,
          movementType: "initial_stock",
          quantityDelta: quantityAvailable,
          reason: "initial_stock:medication_catalog",
          actorUserId: actor.userId,
          metadata: {
            medicationCatalogId: catalog.id,
            code: catalog.code,
            codeSystem: catalog.codeSystem,
            locationCode,
            source: "medication_catalog",
          },
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          action: "create",
          resourceType: "PharmacyStockItem",
          resourceId: stockItem.id,
          purpose: "pharmacy_stock_from_medication_catalog",
          outcome: "success",
          metadata: {
            medicationCatalogId: catalog.id,
            movementId: movement.id,
            quantityAvailable,
            batchNumber,
            warnings,
          },
        },
        { runner, propagateErrors: true },
      );

      return { stockItem, movement };
    });

    await this.runLowStockHook(result.stockItem);

    return {
      ...result,
      catalog: catalogSummary,
      warnings,
    };
  }

  async linkMedicationCatalog(
    actor: PrescriptionActor,
    stockItemId: string,
    body: LinkStockToMedicationCatalogBody,
  ): Promise<LinkStockToMedicationCatalogResult> {
    requirePharmacyCapability(actor, "pharmacy.stock.adjust");
    const id = parseStockItemId(stockItemId);

    const existing = await this.stockRepo.findByIdForPharmacy(id, actor.tenantId);
    if (!existing) {
      throw PrescriptionServiceError.notFound(
        "stock_item_not_found",
        "Stock item does not exist.",
      );
    }

    const catalog = await this.resolveCatalog(body);
    if (!catalog.isActive) {
      throw PrescriptionServiceError.badRequest(
        "medication_catalog_inactive",
        "Medication catalog row is inactive.",
      );
    }

    if (
      existing.medicationCatalogId &&
      existing.medicationCatalogId !== catalog.id
    ) {
      throw PrescriptionServiceError.conflict(
        "stock_already_linked",
        "Stock item is already linked to a different catalog row.",
      );
    }

    const warnings = buildCatalogWarnings(catalog);
    const catalogSummary = toCatalogSummary(catalog);
    const medicationName = catalog.normalizedDisplayName ?? catalog.name;
    const availabilityStatus = mergeLinkAvailabilityStatus(
      existing,
      catalog,
    );

    const stockItem = await this.txRunner(async (runner: QueryRunner) => {
      const updated = await this.stockRepo.linkMedicationCatalog(
        id,
        actor.tenantId,
        {
          medicationCatalogId: catalog.id,
          medicationCode: catalog.code,
          medicationCodeSystem: catalog.codeSystem,
          medicationName,
          activeSubstance: catalog.activeSubstance,
          genericGroupCode: catalog.genericGroupCode,
          availabilityStatus,
        },
        runner,
      );
      if (!updated) {
        throw PrescriptionServiceError.notFound(
          "stock_item_not_found",
          "Stock item does not exist.",
        );
      }

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          action: "update",
          resourceType: "PharmacyStockItem",
          resourceId: id,
          purpose: "pharmacy_stock_link_medication_catalog",
          outcome: "success",
          metadata: {
            medicationCatalogId: catalog.id,
            previousCatalogId: existing.medicationCatalogId,
            warnings,
          },
        },
        { runner, propagateErrors: true },
      );

      return updated;
    });

    return { stockItem, catalog: catalogSummary, warnings };
  }

  private async resolveCatalog(
    body: CreateStockFromMedicationCatalogBody | LinkStockToMedicationCatalogBody,
  ): Promise<MedicationCatalogRow> {
    const catalogId = typeof body.medicationCatalogId === "string"
      ? body.medicationCatalogId.trim()
      : "";
    if (catalogId) {
      if (!isUuid(catalogId)) {
        throw PrescriptionServiceError.badRequest(
          "invalid_medication_catalog_id",
          "medicationCatalogId must be a UUID.",
        );
      }
      const row = await this.catalogRepo.findById(catalogId);
      if (!row) {
        throw PrescriptionServiceError.notFound(
          "medication_catalog_not_found",
          "Medication catalog row not found.",
        );
      }
      return row;
    }

    const code = typeof body.code === "string" ? body.code.trim() : "";
    const codeSystem = typeof body.codeSystem === "string"
      ? body.codeSystem.trim()
      : "";
    if (!code || !codeSystem) {
      throw PrescriptionServiceError.badRequest(
        "medication_catalog_reference_required",
        "Provide medicationCatalogId or both code and codeSystem.",
      );
    }

    const row = await this.catalogRepo.findByCode(code, codeSystem);
    if (!row) {
      throw PrescriptionServiceError.notFound(
        "medication_catalog_not_found",
        "Medication catalog row not found.",
      );
    }
    return row;
  }

  private async runLowStockHook(item: PharmacyStockItem): Promise<void> {
    try {
      await this.lowStockDetection.processStockItem(item);
    } catch (err) {
      console.warn(
        `[PharmacyStockCatalogService] low-stock detection failed for stock=${item.id}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
}

function resolveAvailabilityStatus(
  catalog: MedicationCatalogRow,
  quantityAvailable: number,
  reorderThreshold: number,
): MedicationAvailabilityStatus {
  if (catalog.isControlled || catalog.requiresSecureFlow) {
    return "controlled_stock_requires_validation";
  }
  if (reorderThreshold > 0 && quantityAvailable <= reorderThreshold) {
    return "low_stock";
  }
  return "in_stock";
}

function mergeLinkAvailabilityStatus(
  existing: PharmacyStockItem,
  catalog: MedicationCatalogRow,
): MedicationAvailabilityStatus {
  if (catalog.isControlled || catalog.requiresSecureFlow) {
    return "controlled_stock_requires_validation";
  }
  if (existing.availabilityStatus === "not_stocked_anymore") {
    return existing.availabilityStatus;
  }
  if (
    existing.reorderThreshold > 0 &&
    existing.quantityAvailable <= existing.reorderThreshold
  ) {
    return "low_stock";
  }
  return existing.availabilityStatus;
}

function buildCatalogWarnings(catalog: MedicationCatalogRow): string[] {
  const warnings: string[] = [];
  if (catalog.isControlled) {
    warnings.push("controlled_substance_private_stock");
  }
  if (catalog.requiresSecureFlow) {
    warnings.push("secured_prescription_private_stock");
  }
  if (catalog.prescriptionRequired) {
    warnings.push("prescription_required_private_stock");
  }
  return warnings;
}

function toCatalogSummary(
  catalog: MedicationCatalogRow,
): MedicationCatalogStockSummary {
  return {
    medicationCatalogId: catalog.id,
    code: catalog.code,
    codeSystem: catalog.codeSystem,
    normalizedDisplayName: catalog.normalizedDisplayName ?? catalog.name,
    sourceSystem: catalog.sourceSystem,
    prescriptionRequired: catalog.prescriptionRequired,
    securedPrescriptionRequired: catalog.requiresSecureFlow ||
      catalog.isControlled,
    controlledSubstanceFlag: catalog.isControlled,
  };
}

function parseNonNegativeQuantity(
  raw: number,
  field: string,
  mustBePositive: boolean,
): number {
  if (!Number.isFinite(raw)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_quantity",
      `${field} must be a number.`,
    );
  }
  if (raw < 0) {
    throw PrescriptionServiceError.badRequest(
      "negative_quantity_not_allowed",
      `${field} cannot be negative.`,
    );
  }
  if (mustBePositive && raw <= 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_quantity",
      `${field} must be greater than zero.`,
    );
  }
  return raw;
}

function parseOptionalPrice(raw: number | null | undefined): number | null {
  if (raw == null) return null;
  if (!Number.isFinite(raw) || raw < 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_sale_price",
      "salePrice must be a non-negative number.",
    );
  }
  return raw;
}

function normalizeOptionalText(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim();
  return s.length ? s : null;
}

function normalizeOptionalDate(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_expiry_date",
      "expiryDate must be YYYY-MM-DD.",
    );
  }
  return s;
}

function assertExpiryAllowed(
  expiryDate: string | null,
  allowExpiredBatch: boolean,
): void {
  if (!expiryDate || allowExpiredBatch) return;
  const today = new Date().toISOString().slice(0, 10);
  if (expiryDate < today) {
    throw PrescriptionServiceError.badRequest(
      "expired_batch_not_allowed",
      "Batch expiry date is in the past. Confirm to load expired stock.",
    );
  }
}

function parseStockItemId(raw: string): string {
  if (!isUuid(raw)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_stock_item_id",
      "Stock item id must be a UUID.",
    );
  }
  return raw.trim();
}

function isUuid(v: string): boolean {
  return UUID_RE.test(v.trim());
}

export const pharmacyStockCatalogService = new PharmacyStockCatalogService();
