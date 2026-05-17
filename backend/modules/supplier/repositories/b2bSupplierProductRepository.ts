import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  B2bProductAvailabilityStatus,
  B2bSupplierProduct,
  B2bSupplierProductStatus,
  ProductRegulationType,
} from "../types/b2bSupplierProduct.ts";
import { B2B_SUPPLIER_PRODUCT_VISIBILITY } from "../types/b2bSupplierProduct.ts";

type Querier = Pick<QueryRunner, "query">;

const RETURNING = `
  id::text                         AS id,
  supplier_tenant_id::text         AS supplier_tenant_id,
  medication_catalog_id::text      AS medication_catalog_id,
  supplier_sku,
  display_name,
  description,
  unit_price::text                 AS unit_price,
  currency,
  minimum_order_quantity,
  pack_size,
  availability_status,
  regulatory_type,
  visibility,
  status,
  created_at,
  updated_at`;

function rowToProduct(row: Record<string, unknown>): B2bSupplierProduct {
  return {
    id: String(row.id),
    supplierTenantId: String(row.supplier_tenant_id),
    medicationCatalogId: row.medication_catalog_id != null
      ? String(row.medication_catalog_id)
      : null,
    supplierSku: String(row.supplier_sku),
    displayName: String(row.display_name),
    description: row.description != null ? String(row.description) : null,
    unitPrice: String(row.unit_price),
    currency: String(row.currency),
    minimumOrderQuantity: Number(row.minimum_order_quantity),
    packSize: Number(row.pack_size),
    availabilityStatus: String(
      row.availability_status,
    ) as B2bProductAvailabilityStatus,
    regulatoryType: String(row.regulatory_type) as ProductRegulationType,
    visibility: String(row.visibility) as B2bSupplierProduct["visibility"],
    status: String(row.status) as B2bSupplierProductStatus,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export interface B2bProductListFilters {
  status?: B2bSupplierProductStatus | null;
  availabilityStatus?: B2bProductAvailabilityStatus | null;
  limit?: number;
  offset?: number;
}

export class B2bSupplierProductRepository {
  async listForSupplier(
    supplierTenantId: string,
    filters: B2bProductListFilters = {},
    runner: Querier = postgresService,
  ): Promise<B2bSupplierProduct[]> {
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
    const offset = Math.max(filters.offset ?? 0, 0);
    const params: unknown[] = [supplierTenantId];
    const clauses: string[] = [];

    if (filters.status) {
      params.push(filters.status);
      clauses.push(`AND status = $${params.length}`);
    }
    if (filters.availabilityStatus) {
      params.push(filters.availabilityStatus);
      clauses.push(`AND availability_status = $${params.length}`);
    }
    params.push(limit, offset);

    const { rows } = await runner.query(
      `SELECT ${RETURNING}
         FROM b2b_supplier_products
        WHERE supplier_tenant_id = $1
          ${clauses.join("\n          ")}
        ORDER BY updated_at DESC
        LIMIT $${params.length - 1}
        OFFSET $${params.length}`,
      params,
    );
    return (rows as Record<string, unknown>[]).map(rowToProduct);
  }

  async findByIdForSupplier(
    productId: string,
    supplierTenantId: string,
    runner: Querier = postgresService,
  ): Promise<B2bSupplierProduct | null> {
    const { rows } = await runner.query(
      `SELECT ${RETURNING}
         FROM b2b_supplier_products
        WHERE id = $1
          AND supplier_tenant_id = $2`,
      [productId, supplierTenantId],
    );
    if (rows.length === 0) return null;
    return rowToProduct(rows[0] as Record<string, unknown>);
  }

  async create(
    input: {
      supplierTenantId: string;
      medicationCatalogId: string | null;
      supplierSku: string;
      displayName: string;
      description: string | null;
      unitPrice: string;
      currency: string;
      minimumOrderQuantity: number;
      packSize: number;
      availabilityStatus: B2bProductAvailabilityStatus;
      regulatoryType: ProductRegulationType;
      status: B2bSupplierProductStatus;
    },
    runner: Querier = postgresService,
  ): Promise<B2bSupplierProduct> {
    const { rows } = await runner.query(
      `INSERT INTO b2b_supplier_products (
         supplier_tenant_id,
         medication_catalog_id,
         supplier_sku,
         display_name,
         description,
         unit_price,
         currency,
         minimum_order_quantity,
         pack_size,
         availability_status,
         regulatory_type,
         visibility,
         status
       )
       VALUES ($1, $2, $3, $4, $5, $6::numeric, $7, $8, $9, $10, $11, $12, $13)
       RETURNING ${RETURNING}`,
      [
        input.supplierTenantId,
        input.medicationCatalogId,
        input.supplierSku,
        input.displayName,
        input.description,
        input.unitPrice,
        input.currency,
        input.minimumOrderQuantity,
        input.packSize,
        input.availabilityStatus,
        input.regulatoryType,
        B2B_SUPPLIER_PRODUCT_VISIBILITY,
        input.status,
      ],
    );
    return rowToProduct(rows[0] as Record<string, unknown>);
  }

  async update(
    productId: string,
    supplierTenantId: string,
    patch: {
      medicationCatalogId?: string | null;
      supplierSku?: string;
      displayName?: string;
      description?: string | null;
      unitPrice?: string;
      currency?: string;
      minimumOrderQuantity?: number;
      packSize?: number;
      availabilityStatus?: B2bProductAvailabilityStatus;
      regulatoryType?: ProductRegulationType;
      status?: B2bSupplierProductStatus;
    },
    runner: Querier = postgresService,
  ): Promise<B2bSupplierProduct | null> {
    const sets: string[] = ["updated_at = now()"];
    const params: unknown[] = [productId, supplierTenantId];

    const add = (col: string, val: unknown) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (patch.medicationCatalogId !== undefined) {
      add("medication_catalog_id", patch.medicationCatalogId);
    }
    if (patch.supplierSku !== undefined) add("supplier_sku", patch.supplierSku);
    if (patch.displayName !== undefined) add("display_name", patch.displayName);
    if (patch.description !== undefined) add("description", patch.description);
    if (patch.unitPrice !== undefined) add("unit_price", patch.unitPrice);
    if (patch.currency !== undefined) add("currency", patch.currency);
    if (patch.minimumOrderQuantity !== undefined) {
      add("minimum_order_quantity", patch.minimumOrderQuantity);
    }
    if (patch.packSize !== undefined) add("pack_size", patch.packSize);
    if (patch.availabilityStatus !== undefined) {
      add("availability_status", patch.availabilityStatus);
    }
    if (patch.regulatoryType !== undefined) {
      add("regulatory_type", patch.regulatoryType);
    }
    if (patch.status !== undefined) add("status", patch.status);

    if (sets.length === 1) {
      return await this.findByIdForSupplier(productId, supplierTenantId, runner);
    }

    const { rows } = await runner.query(
      `UPDATE b2b_supplier_products
          SET ${sets.join(", ")}
        WHERE id = $1
          AND supplier_tenant_id = $2
       RETURNING ${RETURNING}`,
      params,
    );
    if (rows.length === 0) return null;
    return rowToProduct(rows[0] as Record<string, unknown>);
  }
}

export const b2bSupplierProductRepository = new B2bSupplierProductRepository();
