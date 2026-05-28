import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import { B2B_SUPPLIER_PRODUCT_VISIBILITY } from "../types/b2bSupplierProduct.ts";
import type {
  PharmacyB2bCatalogProduct,
  PharmacyB2bCatalogProductLink,
} from "../types/pharmacyB2bCatalog.ts";

type Querier = Pick<QueryRunner, "query">;

const ACTIVE_RELATIONSHIP = `rel.status = 'active'`;
const ACTIVE_SUPPLIER = `st.status = 'active'`;
const ACTIVE_PRODUCT = `p.status = 'active'`;
const B2B_VISIBILITY = `p.visibility = '${B2B_SUPPLIER_PRODUCT_VISIBILITY}'`;

function rowToCatalogProduct(
  row: Record<string, unknown>,
): PharmacyB2bCatalogProduct {
  return {
    productId: String(row.product_id),
    supplierTenantId: String(row.supplier_tenant_id),
    supplierLegalName: String(row.supplier_legal_name),
    supplierTradingName: row.supplier_trading_name == null
      ? null
      : String(row.supplier_trading_name),
    supplierSku: String(row.supplier_sku),
    displayName: String(row.display_name),
    unitPrice: String(row.unit_price),
    currency: String(row.currency),
    packSize: Number(row.pack_size),
    minimumOrderQuantity: Number(row.minimum_order_quantity),
    availabilityStatus: String(
      row.availability_status,
    ) as PharmacyB2bCatalogProduct["availabilityStatus"],
    regulatoryType: String(
      row.regulatory_type,
    ) as PharmacyB2bCatalogProduct["regulatoryType"],
    visibility: String(
      row.visibility,
    ) as PharmacyB2bCatalogProduct["visibility"],
    medicationCatalogId: row.medication_catalog_id == null
      ? null
      : String(row.medication_catalog_id),
  };
}

function rowToProductLink(
  row: Record<string, unknown>,
): PharmacyB2bCatalogProductLink {
  return {
    productId: String(row.product_id),
    supplierTenantId: String(row.supplier_tenant_id),
    supplierLegalName: String(row.supplier_legal_name),
    supplierTradingName: row.supplier_trading_name == null
      ? null
      : String(row.supplier_trading_name),
    supplierSku: String(row.supplier_sku),
    displayName: String(row.display_name),
    unitPrice: String(row.unit_price),
    currency: String(row.currency),
    packSize: Number(row.pack_size),
    regulatoryType: String(
      row.regulatory_type,
    ) as PharmacyB2bCatalogProductLink["regulatoryType"],
  };
}

export interface PharmacyB2bCatalogSearchFilters {
  search?: string | null;
  supplierTenantId?: string | null;
  regulatoryType?: string | null;
  limit?: number;
}

export class PharmacyB2bCatalogRepository {
  async searchForPharmacy(
    pharmacyTenantId: string,
    filters: PharmacyB2bCatalogSearchFilters = {},
    runner: Querier = postgresService,
  ): Promise<PharmacyB2bCatalogProduct[]> {
    const limit = Math.min(Math.max(filters.limit ?? 50, 1), 100);
    const params: unknown[] = [pharmacyTenantId];
    const clauses: string[] = [];

    if (filters.supplierTenantId) {
      params.push(filters.supplierTenantId);
      clauses.push(`AND p.supplier_tenant_id = $${params.length}`);
    }
    if (filters.regulatoryType) {
      params.push(filters.regulatoryType);
      clauses.push(`AND p.regulatory_type = $${params.length}`);
    }
    if (filters.search?.trim()) {
      params.push(`%${filters.search.trim()}%`);
      clauses.push(
        `AND (p.display_name ILIKE $${params.length} OR p.supplier_sku ILIKE $${params.length})`,
      );
    }
    params.push(limit);

    const { rows } = await runner.query(
      `SELECT
         p.id::text                    AS product_id,
         p.supplier_tenant_id::text    AS supplier_tenant_id,
         st.legal_name                 AS supplier_legal_name,
         st.trading_name               AS supplier_trading_name,
         p.supplier_sku,
         p.display_name,
         p.unit_price::text            AS unit_price,
         p.currency,
         p.pack_size,
         p.minimum_order_quantity,
         p.availability_status,
         p.regulatory_type,
         p.visibility,
         p.medication_catalog_id::text AS medication_catalog_id
       FROM b2b_supplier_products p
       INNER JOIN supplier_tenants st
         ON st.tenant_id = p.supplier_tenant_id
        AND ${ACTIVE_SUPPLIER}
       INNER JOIN pharmacy_supplier_relationships rel
         ON rel.supplier_tenant_id = p.supplier_tenant_id
        AND rel.pharmacy_tenant_id = $1
        AND ${ACTIVE_RELATIONSHIP}
       WHERE ${ACTIVE_PRODUCT}
         AND ${B2B_VISIBILITY}
         ${clauses.join("\n         ")}
       ORDER BY p.display_name ASC
       LIMIT $${params.length}`,
      params,
    );
    return (rows as Record<string, unknown>[]).map(rowToCatalogProduct);
  }

  /**
   * Browse-only catalogue for Find suppliers — active supplier tenant + active SKUs.
   * Does not require `pharmacy_supplier_relationships` (ordering still does).
   */
  async searchForDiscoverableSupplier(
    supplierTenantId: string,
    filters: Omit<PharmacyB2bCatalogSearchFilters, "supplierTenantId"> = {},
    runner: Querier = postgresService,
  ): Promise<PharmacyB2bCatalogProduct[]> {
    const limit = Math.min(Math.max(filters.limit ?? 50, 1), 100);
    const params: unknown[] = [supplierTenantId];
    const clauses: string[] = [];

    if (filters.regulatoryType) {
      params.push(filters.regulatoryType);
      clauses.push(`AND p.regulatory_type = $${params.length}`);
    }
    if (filters.search?.trim()) {
      params.push(`%${filters.search.trim()}%`);
      clauses.push(
        `AND (p.display_name ILIKE $${params.length} OR p.supplier_sku ILIKE $${params.length})`,
      );
    }
    params.push(limit);

    const { rows } = await runner.query(
      `SELECT
         p.id::text                    AS product_id,
         p.supplier_tenant_id::text    AS supplier_tenant_id,
         st.legal_name                 AS supplier_legal_name,
         st.trading_name               AS supplier_trading_name,
         p.supplier_sku,
         p.display_name,
         p.unit_price::text            AS unit_price,
         p.currency,
         p.pack_size,
         p.minimum_order_quantity,
         p.availability_status,
         p.regulatory_type,
         p.visibility,
         p.medication_catalog_id::text AS medication_catalog_id
       FROM b2b_supplier_products p
       INNER JOIN supplier_tenants st
         ON st.tenant_id = p.supplier_tenant_id
        AND st.tenant_id = $1::uuid
        AND ${ACTIVE_SUPPLIER}
       WHERE ${ACTIVE_PRODUCT}
         AND ${B2B_VISIBILITY}
         ${clauses.join("\n         ")}
       ORDER BY p.display_name ASC
       LIMIT $${params.length}`,
      params,
    );
    return (rows as Record<string, unknown>[]).map(rowToCatalogProduct);
  }

  async findAccessibleProductForPharmacy(
    productId: string,
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<
    (PharmacyB2bCatalogProduct & {
      medicationCode: string | null;
      medicationCodeSystem: string | null;
    }) | null
  > {
    const { rows } = await runner.query(
      `SELECT
         p.id::text                    AS product_id,
         p.supplier_tenant_id::text    AS supplier_tenant_id,
         st.legal_name                 AS supplier_legal_name,
         st.trading_name               AS supplier_trading_name,
         p.supplier_sku,
         p.display_name,
         p.unit_price::text            AS unit_price,
         p.currency,
         p.pack_size,
         p.minimum_order_quantity,
         p.availability_status,
         p.regulatory_type,
         p.visibility,
         p.medication_catalog_id::text AS medication_catalog_id,
         mc.code                       AS medication_code,
         mc.code_system                AS medication_code_system
       FROM b2b_supplier_products p
       INNER JOIN supplier_tenants st
         ON st.tenant_id = p.supplier_tenant_id
        AND ${ACTIVE_SUPPLIER}
       INNER JOIN pharmacy_supplier_relationships rel
         ON rel.supplier_tenant_id = p.supplier_tenant_id
        AND rel.pharmacy_tenant_id = $2
        AND ${ACTIVE_RELATIONSHIP}
       LEFT JOIN medication_catalog mc
         ON mc.id = p.medication_catalog_id
      WHERE p.id = $1
        AND ${ACTIVE_PRODUCT}
        AND ${B2B_VISIBILITY}`,
      [productId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    const row = rows[0] as Record<string, unknown>;
    return {
      ...rowToCatalogProduct(row),
      medicationCode: row.medication_code == null
        ? null
        : String(row.medication_code),
      medicationCodeSystem: row.medication_code_system == null
        ? null
        : String(row.medication_code_system),
    };
  }

  /**
   * Returns product id when exactly one active B2B SKU matches the medication code.
   */
  async findUniqueActiveProductIdForMedication(
    pharmacyTenantId: string,
    medicationCode: string,
    medicationCodeSystem: string,
    runner: Querier = postgresService,
  ): Promise<string | null> {
    const { rows } = await runner.query(
      `SELECT p.id::text AS product_id
       FROM b2b_supplier_products p
       INNER JOIN supplier_tenants st
         ON st.tenant_id = p.supplier_tenant_id
        AND ${ACTIVE_SUPPLIER}
       INNER JOIN pharmacy_supplier_relationships rel
         ON rel.supplier_tenant_id = p.supplier_tenant_id
        AND rel.pharmacy_tenant_id = $1
        AND ${ACTIVE_RELATIONSHIP}
       INNER JOIN medication_catalog mc
         ON mc.id = p.medication_catalog_id
        AND mc.code = $2
        AND mc.code_system = $3
        AND mc.is_active = true
       WHERE ${ACTIVE_PRODUCT}
         AND ${B2B_VISIBILITY}`,
      [pharmacyTenantId, medicationCode, medicationCodeSystem],
    );
    if (rows.length !== 1) return null;
    return String((rows[0] as Record<string, unknown>).product_id);
  }

  async findProductLinkById(
    productId: string,
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyB2bCatalogProductLink | null> {
    const { rows } = await runner.query(
      `SELECT
         p.id::text                    AS product_id,
         p.supplier_tenant_id::text    AS supplier_tenant_id,
         st.legal_name                 AS supplier_legal_name,
         st.trading_name               AS supplier_trading_name,
         p.supplier_sku,
         p.display_name,
         p.unit_price::text            AS unit_price,
         p.currency,
         p.pack_size,
         p.regulatory_type
       FROM b2b_supplier_products p
       INNER JOIN supplier_tenants st
         ON st.tenant_id = p.supplier_tenant_id
        AND ${ACTIVE_SUPPLIER}
       INNER JOIN pharmacy_supplier_relationships rel
         ON rel.supplier_tenant_id = p.supplier_tenant_id
        AND rel.pharmacy_tenant_id = $2
        AND ${ACTIVE_RELATIONSHIP}
       WHERE p.id = $1
         AND ${ACTIVE_PRODUCT}
         AND ${B2B_VISIBILITY}`,
      [productId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    return rowToProductLink(rows[0] as Record<string, unknown>);
  }
}

export const pharmacyB2bCatalogRepository = new PharmacyB2bCatalogRepository();
