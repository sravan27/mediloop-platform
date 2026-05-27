/**
 * Single source of truth: may this stock item be published to the public marketplace?
 *
 * Subscription entitlement is checked separately and never overrides these rules.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import {
  isStockEligibleForPharmacyMarketplace,
  type StockCatalogComplianceFlags,
} from "./pharmacyMarketplaceCompliance.ts";
import type { MarketplaceListingComplianceStatus } from "../types/pharmacyMarketplaceListingLifecycle.ts";

export interface MarketplacePublishGuardResult {
  allowed: boolean;
  complianceStatus: MarketplaceListingComplianceStatus;
  reasons: string[];
}

export interface StockPublishGuardRow {
  stockItemId: string;
  pharmacyTenantId: string;
  medicationName: string;
  medicationCatalogId: string | null;
  quantityAvailable: number;
  expiryDate: string | null;
  salePrice: number | null;
  catalogIsActive: boolean | null;
  flags: StockCatalogComplianceFlags;
  existingPublicTitle: string | null;
  existingPublicPrice: string | null;
  existingCategoryLabel: string | null;
}

export async function loadStockRowForPublishGuard(
  stockItemId: string,
  pharmacyTenantId?: string,
): Promise<StockPublishGuardRow | null> {
  const params: unknown[] = [stockItemId];
  let tenantClause = "";
  if (pharmacyTenantId) {
    tenantClause = " AND si.pharmacy_tenant_id = $2";
    params.push(pharmacyTenantId);
  }

  const { rows } = await postgresService.query(
    `SELECT
       si.id::text AS stock_item_id,
       si.pharmacy_tenant_id::text AS pharmacy_tenant_id,
       si.medication_name,
       si.medication_catalog_id::text AS medication_catalog_id,
       si.quantity_available,
       si.expiry_date::text AS expiry_date,
       si.sale_price,
       COALESCE(mc.prescription_required, false) AS prescription_required,
       COALESCE(mc.requires_secure_flow, false) AS secured_prescription_required,
       COALESCE(mc.is_controlled, false) AS controlled_substance_flag,
       si.availability_status,
       mc.is_marketplace_eligible AS catalog_marketplace_eligible,
       mc.marketplace_block_reason AS catalog_marketplace_block_reason,
       mc.is_active AS catalog_is_active,
       l.public_title AS existing_public_title,
       l.public_price::text AS existing_public_price,
       l.category_label AS existing_category_label
     FROM pharmacy_stock_items si
     LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
     LEFT JOIN pharmacy_marketplace_listings l
       ON l.stock_item_id = si.id AND l.pharmacy_tenant_id = si.pharmacy_tenant_id
     WHERE si.id = $1${tenantClause}`,
    params,
  );
  if (rows.length === 0) return null;
  const row = rows[0] as Record<string, unknown>;
  return {
    stockItemId: String(row.stock_item_id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    medicationName: String(row.medication_name),
    medicationCatalogId: row.medication_catalog_id
      ? String(row.medication_catalog_id)
      : null,
    quantityAvailable: Number(row.quantity_available),
    expiryDate: row.expiry_date ? String(row.expiry_date) : null,
    salePrice: row.sale_price != null ? Number(row.sale_price) : null,
    catalogIsActive: row.catalog_is_active == null
      ? null
      : Boolean(row.catalog_is_active),
    flags: {
      prescriptionRequired: Boolean(row.prescription_required),
      securedPrescriptionRequired: Boolean(row.secured_prescription_required),
      controlledSubstanceFlag: Boolean(row.controlled_substance_flag),
      availabilityStatus: String(row.availability_status),
      catalogMarketplaceEligible: row.catalog_marketplace_eligible == null
        ? null
        : Boolean(row.catalog_marketplace_eligible),
      catalogMarketplaceBlockReason: row.catalog_marketplace_block_reason == null
        ? null
        : String(row.catalog_marketplace_block_reason),
    },
    existingPublicTitle: row.existing_public_title
      ? String(row.existing_public_title)
      : null,
    existingPublicPrice: row.existing_public_price
      ? String(row.existing_public_price)
      : null,
    existingCategoryLabel: row.existing_category_label
      ? String(row.existing_category_label)
      : null,
  };
}

/** Rx / stock / catalog gates for management UI (draft listing allowed). */
export function evaluateMarketplaceStockEligibility(
  row: StockPublishGuardRow,
): MarketplacePublishGuardResult {
  const reasons: string[] = [];

  if (row.flags.prescriptionRequired) {
    return block("blocked_rx", ["Prescription required — not allowed on public marketplace."]);
  }
  if (row.flags.securedPrescriptionRequired) {
    return block("blocked_secured", [
      "Secured prescription product — not allowed on public marketplace.",
    ]);
  }
  if (row.flags.controlledSubstanceFlag) {
    return block("blocked_controlled", [
      "Controlled substance — not allowed on public marketplace.",
    ]);
  }

  if (row.catalogIsActive === false) {
    reasons.push("Medication catalog row is inactive.");
  }

  if (!isStockEligibleForPharmacyMarketplace(row.flags)) {
    if (row.flags.catalogMarketplaceBlockReason) {
      reasons.push(row.flags.catalogMarketplaceBlockReason);
    } else {
      reasons.push("Product is not eligible for the public marketplace.");
    }
  }

  if (row.quantityAvailable <= 0) {
    reasons.push("No stock available.");
  }

  if (row.expiryDate) {
    const expiry = new Date(row.expiryDate);
    if (!Number.isNaN(expiry.getTime()) && expiry < startOfTodayUtc()) {
      reasons.push("Stock batch has expired.");
    }
  }

  if (reasons.length > 0) {
    return {
      allowed: false,
      complianceStatus: "blocked_missing_data",
      reasons,
    };
  }

  return { allowed: true, complianceStatus: "eligible", reasons: [] };
}

/** Full publish guard including merchandising fields. */
export function evaluateMarketplacePublishGuard(
  row: StockPublishGuardRow,
): MarketplacePublishGuardResult {
  const base = evaluateMarketplaceStockEligibility(row);
  if (!base.allowed) return base;

  const reasons: string[] = [];

  const title = (row.existingPublicTitle ?? row.medicationName).trim();
  if (!title) reasons.push("Public title is required.");

  const price = row.existingPublicPrice ?? (
    row.salePrice != null ? row.salePrice.toFixed(2) : null
  );
  if (!price) reasons.push("Public price is required.");

  const category = row.existingCategoryLabel?.trim();
  if (!category) reasons.push("Category is required.");

  if (reasons.length > 0) {
    return {
      allowed: false,
      complianceStatus: "blocked_missing_data",
      reasons,
    };
  }

  return {
    allowed: true,
    complianceStatus: "eligible",
    reasons: [],
  };
}

/** Async guard used by APIs and services. */
export async function canPublishStockItemToMarketplace(
  stockItemId: string,
  pharmacyTenantId?: string,
): Promise<MarketplacePublishGuardResult> {
  const row = await loadStockRowForPublishGuard(stockItemId, pharmacyTenantId);
  if (!row) {
    return {
      allowed: false,
      complianceStatus: "blocked_missing_data",
      reasons: ["Stock item not found."],
    };
  }
  return evaluateMarketplacePublishGuard(row);
}

function block(
  status: MarketplaceListingComplianceStatus,
  reasons: string[],
): MarketplacePublishGuardResult {
  return { allowed: false, complianceStatus: status, reasons };
}

function startOfTodayUtc(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}
