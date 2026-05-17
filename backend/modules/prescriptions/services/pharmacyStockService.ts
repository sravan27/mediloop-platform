/**
 * Inventory PR A — read-only pharmacy stock list.
 *
 *   GET /api/pharmacy/stock — tenant-scoped rows from `pharmacy_stock_items`
 *
 * No mutations, no catalog/marketplace reads, no outbox.
 */

import {
  PharmacyStockRepository,
  type PharmacyStockInventoryFilters,
} from "../repositories/pharmacyStockRepository.ts";
import type {
  MedicationAvailabilityStatus,
  PharmacyStockListItem,
} from "../types/index.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";

const PHARMACY_ROLES: ReadonlySet<string> = new Set([
  "pharmacist",
  "pharmacy_owner",
]);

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

const DEFAULT_LIST_LIMIT = 100;
const MAX_LIST_LIMIT = 200;

export interface ListPharmacyStockQuery {
  search?: string | null;
  status?: string | null;
  lowStock?: string | null;
  underOrder?: string | null;
  discontinued?: string | null;
  limit?: number | string | null;
  offset?: number | string | null;
}

export class PharmacyStockService {
  constructor(
    private readonly stockRepo: PharmacyStockRepository =
      new PharmacyStockRepository(),
  ) {}

  async list(
    actor: PrescriptionActor,
    query: ListPharmacyStockQuery = {},
  ): Promise<{ items: PharmacyStockListItem[] }> {
    this.requirePharmacyActor(actor);

    const filters: PharmacyStockInventoryFilters = {
      search: query.search?.trim() || null,
      availabilityStatus: query.status
        ? parseAvailabilityStatus(query.status)
        : null,
      lowStockOnly: parseTruthyFlag(query.lowStock),
      underOrderOnly: parseTruthyFlag(query.underOrder),
      discontinuedOnly: parseTruthyFlag(query.discontinued),
      limit: parseLimit(query.limit),
      offset: parseOffset(query.offset),
    };

    const items = await this.stockRepo.listInventoryForPharmacy(
      actor.tenantId,
      filters,
    );
    return { items };
  }

  private requirePharmacyActor(actor: PrescriptionActor): void {
    if (!actor.tenantId || !actor.membershipId) {
      throw PrescriptionServiceError.unauthorized(
        "missing_active_context",
        "An active pharmacy workspace is required.",
      );
    }
    if (!PHARMACY_ROLES.has(actor.role)) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_access_pharmacy_stock",
        "Only pharmacy staff can view inventory.",
      );
    }
  }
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
