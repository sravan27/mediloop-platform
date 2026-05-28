/**
 * Supplier catalog item → public marketplace compliance guard.
 *
 * Entitlement is checked separately and never overrides these rules.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { requiresPrescriptionFlow } from "./supplierProductCompliance.ts";
import type { ProductRegulationType } from "../types/b2bSupplierProduct.ts";
import type { SupplierMarketplaceComplianceStatus } from "../types/supplierMarketplaceListingLifecycle.ts";

export interface SupplierMarketplacePublishGuardResult {
  allowed: boolean;
  complianceStatus: SupplierMarketplaceComplianceStatus;
  reasons: string[];
}

export interface SupplierCatalogPublishGuardRow {
  catalogItemId: string;
  supplierTenantId: string;
  supplierSku: string;
  displayName: string;
  status: string;
  availabilityStatus: string;
  regulatoryType: ProductRegulationType;
  productType: string | null;
  complianceStatus: string | null;
  category: string | null;
  unitPrice: string;
  medicationCatalogId: string | null;
  prescriptionRequired: boolean;
  securedPrescriptionRequired: boolean;
  controlledSubstanceFlag: boolean;
  existingPublicTitle: string | null;
  existingPublicPriceCents: number | null;
  existingCategory: string | null;
}

function block(
  status: SupplierMarketplaceComplianceStatus,
  reasons: string[],
): SupplierMarketplacePublishGuardResult {
  return { allowed: false, complianceStatus: status, reasons };
}

export async function loadSupplierCatalogItemForPublishGuard(
  catalogItemId: string,
  supplierTenantId?: string,
): Promise<SupplierCatalogPublishGuardRow | null> {
  const params: unknown[] = [catalogItemId];
  let tenantClause = "";
  if (supplierTenantId) {
    tenantClause = " AND p.supplier_tenant_id = $2";
    params.push(supplierTenantId);
  }

  const { rows } = await postgresService.query(
    `SELECT
       p.id::text AS catalog_item_id,
       p.supplier_tenant_id::text AS supplier_tenant_id,
       p.supplier_sku,
       p.display_name,
       p.status,
       p.availability_status,
       p.regulatory_type,
       p.product_type,
       p.compliance_status,
       p.category,
       p.unit_price::text AS unit_price,
       p.medication_catalog_id::text AS medication_catalog_id,
       COALESCE(mc.prescription_required, false) AS prescription_required,
       COALESCE(mc.requires_secure_flow, false) AS secured_prescription_required,
       COALESCE(mc.is_controlled, false) AS controlled_substance_flag,
       l.title AS existing_public_title,
       l.public_price_cents AS existing_public_price_cents,
       l.category AS existing_category
     FROM b2b_supplier_products p
     LEFT JOIN medication_catalog mc ON mc.id = p.medication_catalog_id
     LEFT JOIN supplier_marketplace_listings l
       ON l.supplier_catalog_item_id = p.id
      AND l.supplier_tenant_id = p.supplier_tenant_id
     WHERE p.id = $1${tenantClause}`,
    params,
  );
  if (rows.length === 0) return null;
  const row = rows[0] as Record<string, unknown>;
  return {
    catalogItemId: String(row.catalog_item_id),
    supplierTenantId: String(row.supplier_tenant_id),
    supplierSku: String(row.supplier_sku),
    displayName: String(row.display_name),
    status: String(row.status),
    availabilityStatus: String(row.availability_status),
    regulatoryType: String(row.regulatory_type) as ProductRegulationType,
    productType: row.product_type != null ? String(row.product_type) : null,
    complianceStatus: row.compliance_status != null
      ? String(row.compliance_status)
      : null,
    category: row.category != null ? String(row.category) : null,
    unitPrice: String(row.unit_price),
    medicationCatalogId: row.medication_catalog_id
      ? String(row.medication_catalog_id)
      : null,
    prescriptionRequired: Boolean(row.prescription_required),
    securedPrescriptionRequired: Boolean(row.secured_prescription_required),
    controlledSubstanceFlag: Boolean(row.controlled_substance_flag),
    existingPublicTitle: row.existing_public_title
      ? String(row.existing_public_title)
      : null,
    existingPublicPriceCents: row.existing_public_price_cents != null
      ? Number(row.existing_public_price_cents)
      : null,
    existingCategory: row.existing_category != null
      ? String(row.existing_category)
      : null,
  };
}

export function evaluateSupplierCatalogMarketplaceEligibility(
  row: SupplierCatalogPublishGuardRow,
): SupplierMarketplacePublishGuardResult {
  if (row.status !== "active") {
    return block("blocked_missing_data", [
      "Catalog item must be active before marketplace publication.",
    ]);
  }
  if (row.availabilityStatus === "discontinued") {
    return block("blocked_missing_data", [
      "Discontinued catalog items cannot be published.",
    ]);
  }
  if (row.availabilityStatus === "out_of_stock") {
    return block("blocked_missing_data", [
      "Out-of-stock catalog items cannot be published until stock is available.",
    ]);
  }

  if (row.productType === "medication") {
    return block("blocked_rx", [
      "Medication product type requires prescription review and cannot be auto-published.",
    ]);
  }

  if (requiresPrescriptionFlow(row.regulatoryType)) {
    return block("blocked_rx", [
      "Prescription-class products cannot be published on the public marketplace.",
    ]);
  }
  if (row.securedPrescriptionRequired) {
    return block("blocked_secured", [
      "Secured prescription products cannot be published on the public marketplace.",
    ]);
  }
  if (row.controlledSubstanceFlag) {
    return block("blocked_controlled", [
      "Controlled substances cannot be published on the public marketplace.",
    ]);
  }
  if (row.prescriptionRequired) {
    return block("blocked_rx", [
      "Linked medication catalog requires a prescription.",
    ]);
  }

  if (
    row.complianceStatus != null &&
    ["requires_review", "b2b_only", "restricted"].includes(row.complianceStatus)
  ) {
    return block("blocked_restricted", [
      `Catalog compliance status '${row.complianceStatus}' blocks public publication.`,
    ]);
  }

  if (row.regulatoryType === "pharmacy_only") {
    return block("blocked_restricted", [
      "Pharmacy-only products cannot be published on the public marketplace.",
    ]);
  }

  const title = row.existingPublicTitle ?? row.displayName;
  const category = row.existingCategory ?? row.category;
  const priceCents = row.existingPublicPriceCents ??
    Math.round(Number(row.unitPrice) * 100);

  if (!title?.trim()) {
    return block("blocked_missing_data", ["Public title is required."]);
  }
  if (!category?.trim()) {
    return block("blocked_missing_data", ["Category is required for marketplace publication."]);
  }
  if (!Number.isFinite(priceCents) || priceCents <= 0) {
    return block("blocked_missing_data", ["A positive public price is required."]);
  }

  return { allowed: true, complianceStatus: "eligible", reasons: [] };
}

export async function canPublishSupplierCatalogItemToMarketplace(
  catalogItemId: string,
  supplierTenantId: string,
): Promise<SupplierMarketplacePublishGuardResult> {
  const row = await loadSupplierCatalogItemForPublishGuard(
    catalogItemId,
    supplierTenantId,
  );
  if (!row) {
    return block("blocked_missing_data", ["Supplier catalog item not found."]);
  }
  return evaluateSupplierCatalogMarketplaceEligibility(row);
}
