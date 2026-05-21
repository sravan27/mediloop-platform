/**
 * Pharmacy stock — inventory list (PR A) and manual adjustments (PR B).
 *
 *   GET  /api/pharmacy/stock
 *   GET  /api/pharmacy/stock/:stockItemId/movements
 *   POST /api/pharmacy/stock/:stockItemId/adjust
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { requirePharmacyCapability } from "../authorization/pharmacyAuthorization.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import {
  PharmacyStockRepository,
  type PharmacyStockInventoryFilters,
  type PharmacyStockInventorySortKey,
} from "../repositories/pharmacyStockRepository.ts";
import { StockMovementRepository } from "../repositories/stockMovementRepository.ts";
import type {
  AdjustPharmacyStockBody,
  MedicationAvailabilityStatus,
  PharmacyStockAdjustKind,
  PharmacyStockAdjustResult,
  PharmacyStockItem,
  PharmacyStockListItem,
  StockMovement,
  StockMovementType,
} from "../types/index.ts";
import { ReorderProposalRepository } from "../repositories/reorderProposalRepository.ts";
import { PrescriptionServiceError } from "./errors.ts";
import {
  LowStockDetectionService,
  lowStockDetectionService,
} from "./lowStockDetectionService.ts";
import type {
  PrescriptionActor,
  WithTransactionFn,
} from "./prescriptionService.ts";

export interface PharmacyStockInventorySummary {
  totalStockItems: number;
  lowStockCount: number;
  expiringSoonCount: number;
  linkedToDatabankCount: number;
  pendingReorderProposalCount: number;
}

const AVAILABILITY_STATUSES: ReadonlySet<string> = new Set([
  "in_stock",
  "low_stock",
  "out_of_stock",
  "under_order",
  "not_stocked_anymore",
  "generic_available",
  "requires_special_order",
  "controlled_stock_requires_validation",
  "unknown",
]);

const ADJUST_KINDS: ReadonlySet<string> = new Set([
  "correction",
  "damaged",
  "lost",
  "expired",
  "received",
  "reservation_release",
]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DEFAULT_LIST_LIMIT = 100;
const MAX_LIST_LIMIT = 200;
const DEFAULT_MOVEMENTS_LIMIT = 50;
const MAX_MOVEMENTS_LIMIT = 200;
const MIN_NOTE_LENGTH = 3;

export interface ListPharmacyStockQuery {
  search?: string | null;
  status?: string | null;
  lowStock?: string | null;
  underOrder?: string | null;
  discontinued?: string | null;
  sortBy?: string | null;
  sortDir?: string | null;
  limit?: number | string | null;
  offset?: number | string | null;
}

export interface ListStockMovementsQuery {
  limit?: number | string | null;
}

export class PharmacyStockService {
  constructor(
    private readonly stockRepo: PharmacyStockRepository =
      new PharmacyStockRepository(),
    private readonly movementRepo: StockMovementRepository =
      new StockMovementRepository(),
    private readonly proposalRepo: ReorderProposalRepository =
      new ReorderProposalRepository(),
    private readonly lowStockDetection: LowStockDetectionService =
      lowStockDetectionService,
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
  ) {}

  async list(
    actor: PrescriptionActor,
    query: ListPharmacyStockQuery = {},
  ): Promise<{ items: PharmacyStockListItem[]; total: number }> {
    requirePharmacyCapability(actor, "pharmacy.stock.read");

    const filters: PharmacyStockInventoryFilters = {
      search: query.search?.trim() || null,
      availabilityStatus: query.status
        ? parseAvailabilityStatus(query.status)
        : null,
      lowStockOnly: parseTruthyFlag(query.lowStock),
      underOrderOnly: parseTruthyFlag(query.underOrder),
      discontinuedOnly: parseTruthyFlag(query.discontinued),
      sortBy: parseInventorySortBy(query.sortBy),
      sortDir: parseInventorySortDir(query.sortDir),
      limit: parseLimit(query.limit),
      offset: parseOffset(query.offset),
    };

    const [items, total] = await Promise.all([
      this.stockRepo.listInventoryForPharmacy(actor.tenantId, filters),
      this.stockRepo.countInventoryForPharmacy(actor.tenantId, filters),
    ]);
    return { items, total };
  }

  async inventorySummary(
    actor: PrescriptionActor,
  ): Promise<PharmacyStockInventorySummary> {
    requirePharmacyCapability(actor, "pharmacy.stock.read");

    const [overview, pendingReorderProposalCount] = await Promise.all([
      this.stockRepo.getInventoryOverviewForPharmacy(actor.tenantId),
      this.proposalRepo.countPendingForPharmacy(actor.tenantId),
    ]);

    return {
      totalStockItems: overview.totalStockItems,
      lowStockCount: overview.lowStockCount,
      expiringSoonCount: overview.expiringSoonCount,
      linkedToDatabankCount: overview.linkedToDatabankCount,
      pendingReorderProposalCount,
    };
  }

  async listMovements(
    actor: PrescriptionActor,
    stockItemId: string,
    query: ListStockMovementsQuery = {},
  ): Promise<{ stockItem: PharmacyStockItem; movements: StockMovement[] }> {
    requirePharmacyCapability(actor, "pharmacy.stock.read");
    const id = parseStockItemId(stockItemId);
    const item = await this.requireStockItem(actor.tenantId, id);
    const limit = parseMovementsLimit(query.limit);
    const movements = await this.movementRepo.listByStockItem(
      actor.tenantId,
      id,
      limit,
    );
    return { stockItem: item, movements };
  }

  async adjust(
    actor: PrescriptionActor,
    stockItemId: string,
    body: AdjustPharmacyStockBody,
  ): Promise<PharmacyStockAdjustResult> {
    requirePharmacyCapability(actor, "pharmacy.stock.adjust");
    const id = parseStockItemId(stockItemId);
    const kind = parseAdjustKind(body?.kind);
    const note = parseAdjustNote(body?.note);

    const beforeItem = await this.requireStockItem(actor.tenantId, id);
    const quantitiesBefore = {
      quantityAvailable: beforeItem.quantityAvailable,
      quantityReserved: beforeItem.quantityReserved,
    };

    const plan = buildAdjustPlan(kind, body);

    const result = await this.txRunner(async (runner: QueryRunner) => {
      let updated: PharmacyStockItem | null;

      if (plan.mode === "reservation_release") {
        updated = await this.stockRepo.releaseReservation(
          id,
          actor.tenantId,
          plan.quantity,
          runner,
        );
        if (!updated) {
          throw PrescriptionServiceError.conflict(
            "insufficient_reserved_stock",
            "Cannot release more units than are currently reserved.",
          );
        }
      } else {
        updated = await this.stockRepo.adjustAvailableByDelta(
          id,
          actor.tenantId,
          plan.quantityDelta,
          runner,
        );
        if (!updated) {
          throw PrescriptionServiceError.conflict(
            "negative_stock_not_allowed",
            "Adjustment would result in negative available quantity.",
          );
        }
      }

      const movement = await this.movementRepo.insertMovement(
        {
          pharmacyTenantId: actor.tenantId,
          stockItemId: id,
          movementType: plan.movementType,
          quantityDelta: plan.movementDelta,
          reason: `${plan.reasonPrefix}: ${note}`,
          actorUserId: actor.userId,
          metadata: {
            adjustKind: kind,
            note,
            quantitiesBefore,
            quantitiesAfter: {
              quantityAvailable: updated.quantityAvailable,
              quantityReserved: updated.quantityReserved,
            },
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
          action: "update",
          resourceType: "PharmacyStockItem",
          resourceId: id,
          purpose: "pharmacy_stock_manual_adjustment",
          outcome: "success",
          metadata: {
            movementId: movement.id,
            movementType: plan.movementType,
            adjustKind: kind,
            quantityDelta: plan.movementDelta,
          },
        },
        { runner, propagateErrors: true },
      );

      return {
        stockItem: updated,
        movement,
        quantitiesBefore,
        quantitiesAfter: {
          quantityAvailable: updated.quantityAvailable,
          quantityReserved: updated.quantityReserved,
        },
      };
    });

    try {
      await this.lowStockDetection.processStockItem(result.stockItem);
    } catch (err) {
      console.warn(
        `[PharmacyStockService] low-stock detection after adjust failed for stock=${id}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    return result;
  }

  private async requireStockItem(
    pharmacyTenantId: string,
    stockItemId: string,
  ): Promise<PharmacyStockItem> {
    const item = await this.stockRepo.findByIdForPharmacy(
      stockItemId,
      pharmacyTenantId,
    );
    if (!item) {
      throw PrescriptionServiceError.notFound(
        "stock_item_not_found",
        "Stock item does not exist.",
      );
    }
    return item;
  }
}

interface AdjustPlan {
  mode: "available_delta" | "reservation_release";
  movementType: StockMovementType;
  quantityDelta: number;
  movementDelta: number;
  quantity: number;
  reasonPrefix: string;
}

function buildAdjustPlan(
  kind: PharmacyStockAdjustKind,
  body: AdjustPharmacyStockBody,
): AdjustPlan {
  switch (kind) {
    case "correction": {
      const quantityDelta = parseSignedQuantity(body.quantityDelta, "quantityDelta");
      if (quantityDelta === 0) {
        throw PrescriptionServiceError.badRequest(
          "invalid_adjustment_quantity",
          "Correction requires a non-zero quantityDelta.",
        );
      }
      return {
        mode: "available_delta",
        movementType: "manual_adjustment",
        quantityDelta,
        movementDelta: quantityDelta,
        quantity: Math.abs(quantityDelta),
        reasonPrefix: "manual_correction",
      };
    }
    case "received": {
      const quantity = parsePositiveQuantity(body.quantity, "quantity");
      return {
        mode: "available_delta",
        movementType: "manual_adjustment",
        quantityDelta: quantity,
        movementDelta: quantity,
        quantity,
        reasonPrefix: "manual_received",
      };
    }
    case "damaged":
    case "lost": {
      const quantity = parsePositiveQuantity(body.quantity, "quantity");
      return {
        mode: "available_delta",
        movementType: "damaged",
        quantityDelta: -quantity,
        movementDelta: -quantity,
        quantity,
        reasonPrefix: kind === "lost" ? "manual_lost" : "manual_damaged",
      };
    }
    case "expired": {
      const quantity = parsePositiveQuantity(body.quantity, "quantity");
      return {
        mode: "available_delta",
        movementType: "expired",
        quantityDelta: -quantity,
        movementDelta: -quantity,
        quantity,
        reasonPrefix: "manual_expired",
      };
    }
    case "reservation_release": {
      const quantity = parsePositiveQuantity(body.quantity, "quantity");
      return {
        mode: "reservation_release",
        movementType: "reservation_released",
        quantityDelta: 0,
        movementDelta: quantity,
        quantity,
        reasonPrefix: "manual_reservation_release",
      };
    }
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

function parseAdjustKind(raw: unknown): PharmacyStockAdjustKind {
  if (typeof raw !== "string" || !ADJUST_KINDS.has(raw.trim())) {
    throw PrescriptionServiceError.badRequest(
      "invalid_adjust_kind",
      "Unknown adjustment kind.",
    );
  }
  return raw.trim() as PharmacyStockAdjustKind;
}

function parseAdjustNote(raw: unknown): string {
  if (typeof raw !== "string") {
    throw PrescriptionServiceError.badRequest(
      "adjust_note_required",
      "A note is required for manual stock adjustments.",
    );
  }
  const note = raw.trim();
  if (note.length < MIN_NOTE_LENGTH) {
    throw PrescriptionServiceError.badRequest(
      "adjust_note_required",
      `Note must be at least ${MIN_NOTE_LENGTH} characters.`,
    );
  }
  return note;
}

function parsePositiveQuantity(
  raw: number | undefined,
  field: string,
): number {
  if (raw == null || !Number.isFinite(raw) || raw <= 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_adjustment_quantity",
      `${field} must be a positive number.`,
    );
  }
  return raw;
}

function parseSignedQuantity(
  raw: number | undefined,
  field: string,
): number {
  if (raw == null || !Number.isFinite(raw)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_adjustment_quantity",
      `${field} must be a number.`,
    );
  }
  return raw;
}

function isUuid(v: string): boolean {
  return UUID_RE.test(v.trim());
}

function parseTruthyFlag(v: string | null | undefined): boolean {
  if (v == null || v === "") return false;
  const s = v.trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes";
}

function parseLimit(v: number | string | null | undefined): number {
  if (v == null || v === "") return DEFAULT_LIST_LIMIT;
  const n = typeof v === "number" ? v : Number.parseInt(String(v), 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_LIST_LIMIT;
  return Math.min(n, MAX_LIST_LIMIT);
}

function parseOffset(v: number | string | null | undefined): number {
  if (v == null || v === "") return 0;
  const n = typeof v === "number" ? v : Number.parseInt(String(v), 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

const INVENTORY_SORT_KEYS = new Set<PharmacyStockInventorySortKey>([
  "low_stock",
  "name",
  "updated",
]);

function parseInventorySortBy(
  v: string | null | undefined,
): PharmacyStockInventorySortKey {
  const raw = v?.trim();
  if (raw && INVENTORY_SORT_KEYS.has(raw as PharmacyStockInventorySortKey)) {
    return raw as PharmacyStockInventorySortKey;
  }
  return "low_stock";
}

function parseInventorySortDir(
  v: string | null | undefined,
): "asc" | "desc" {
  return v?.trim().toLowerCase() === "desc" ? "desc" : "asc";
}

function parseMovementsLimit(v: number | string | null | undefined): number {
  if (v == null || v === "") return DEFAULT_MOVEMENTS_LIMIT;
  const n = typeof v === "number" ? v : Number.parseInt(String(v), 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_MOVEMENTS_LIMIT;
  return Math.min(n, MAX_MOVEMENTS_LIMIT);
}

function parseAvailabilityStatus(
  raw: string,
): MedicationAvailabilityStatus {
  const s = raw.trim();
  if (!AVAILABILITY_STATUSES.has(s)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_stock_status",
      "Unknown availability status filter.",
    );
  }
  return s as MedicationAvailabilityStatus;
}

export const pharmacyStockService = new PharmacyStockService();
