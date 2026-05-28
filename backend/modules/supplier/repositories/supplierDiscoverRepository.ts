import { postgresService } from "../../../shared/services/postgresService.ts";
import type { SupplierDiscoverRow } from "../types/supplierDiscover.ts";

function mapRow(row: Record<string, unknown>): SupplierDiscoverRow {
  const categories = Array.isArray(row.product_categories)
    ? row.product_categories.map(String)
    : [];
  const deliveryCapabilities: string[] = [];
  if (row.has_active_catalog === true) {
    deliveryCapabilities.push("b2b_catalog");
  }
  if (row.express_delivery_available === true) {
    deliveryCapabilities.push("express");
  }
  if (row.otc_catalog_available === true) {
    deliveryCapabilities.push("otc");
  }

  const fulfilmentIndicators: string[] = [];
  if (row.has_active_catalog === true) fulfilmentIndicators.push("catalog_live");
  const activeCount = Number(row.active_product_count);
  if (Number.isFinite(activeCount) && activeCount > 0) {
    fulfilmentIndicators.push("products_available");
  }

  const addressJson = row.address_json && typeof row.address_json === "object"
    ? row.address_json as Record<string, unknown>
    : null;
  const region = addressJson?.region != null
    ? String(addressJson.region)
    : addressJson?.city != null
    ? String(addressJson.city)
    : null;

  return {
    supplierId: String(row.tenant_id),
    companyName: String(row.company_name),
    legalName: String(row.legal_name),
    tradingName: row.trading_name != null ? String(row.trading_name) : null,
    logoUrl: null,
    categories,
    country: String(row.country),
    region,
    contactEmail: String(row.contact_email),
    hasActiveCatalog: row.has_active_catalog === true,
    marketplaceParticipation: row.has_active_catalog === true,
    otcCatalogAvailable: row.otc_catalog_available === true,
    expressDeliveryAvailable: row.express_delivery_available === true,
    deliveryCapabilities,
    fulfilmentIndicators,
  };
}

export class SupplierDiscoverRepository {
  /**
   * Approved, active supplier tenants only (excludes draft/rejected/suspended/unprovisioned).
   */
  async listDiscoverable(): Promise<SupplierDiscoverRow[]> {
    const { rows } = await postgresService.query(
      `SELECT
         st.tenant_id,
         COALESCE(sa.company_name, st.trading_name, st.legal_name, t.name) AS company_name,
         st.legal_name,
         st.trading_name,
         sa.country,
         sa.address_json,
         sa.product_categories,
         sa.contact_email,
         EXISTS (
           SELECT 1 FROM b2b_supplier_products p
           WHERE p.supplier_tenant_id = st.tenant_id
             AND p.status = 'active'
         ) AS has_active_catalog,
         EXISTS (
           SELECT 1 FROM b2b_supplier_products p
           WHERE p.supplier_tenant_id = st.tenant_id
             AND p.status = 'active'
             AND p.regulatory_type IN ('otc', 'parapharmacy')
         ) AS otc_catalog_available,
         COALESCE(
           sa.product_categories @> ARRAY['express']::text[]
           OR sa.product_categories @> ARRAY['express_delivery']::text[],
           false
         ) AS express_delivery_available,
         (
           SELECT COUNT(*)::int FROM b2b_supplier_products p
           WHERE p.supplier_tenant_id = st.tenant_id AND p.status = 'active'
         ) AS active_product_count
       FROM supplier_tenants st
       INNER JOIN public.tenants t ON t.id = st.tenant_id
       INNER JOIN LATERAL (
         SELECT sa_inner.*
         FROM supplier_applications sa_inner
         WHERE sa_inner.created_supplier_tenant_id = st.tenant_id
         ORDER BY sa_inner.updated_at DESC
         LIMIT 1
       ) sa ON sa.status IN ('tenant_created', 'onboarded')
       WHERE st.status = 'active'
         AND COALESCE(t.is_active, true) = true
         AND t.tenant_type = 'supplier'
       ORDER BY company_name ASC`,
    );
    return rows.map((r) => mapRow(r as Record<string, unknown>));
  }
}

export const supplierDiscoverRepository = new SupplierDiscoverRepository();
