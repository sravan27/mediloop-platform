import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  SupplierTenant,
  SupplierTenantStatus,
} from "../types/supplier.ts";

type Querier = Pick<QueryRunner, "query">;

function mapRow(row: Record<string, unknown>): SupplierTenant {
  return {
    tenantId: String(row.tenant_id),
    legalName: String(row.legal_name),
    tradingName: row.trading_name != null ? String(row.trading_name) : null,
    status: String(row.status) as SupplierTenantStatus,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class SupplierTenantRepository {
  async findByTenantId(
    tenantId: string,
    runner: Querier = postgresService,
  ): Promise<SupplierTenant | null> {
    const { rows } = await runner.query(
      `SELECT tenant_id, legal_name, trading_name, status, created_at, updated_at
       FROM supplier_tenants
       WHERE tenant_id = $1`,
      [tenantId],
    );
    if (rows.length === 0) return null;
    return mapRow(rows[0] as Record<string, unknown>);
  }

  async isActiveSupplierTenant(
    tenantId: string,
    runner: Querier = postgresService,
  ): Promise<boolean> {
    const row = await this.findByTenantId(tenantId, runner);
    return row?.status === "active";
  }

  async create(
    input: {
      tenantId: string;
      legalName: string;
      tradingName?: string | null;
      status?: SupplierTenantStatus;
    },
    runner: Querier = postgresService,
  ): Promise<SupplierTenant> {
    const { rows } = await runner.query(
      `INSERT INTO supplier_tenants (tenant_id, legal_name, trading_name, status)
       VALUES ($1, $2, $3, $4)
       RETURNING tenant_id, legal_name, trading_name, status, created_at, updated_at`,
      [
        input.tenantId,
        input.legalName,
        input.tradingName ?? null,
        input.status ?? "pending",
      ],
    );
    return mapRow(rows[0] as Record<string, unknown>);
  }
}

export const supplierTenantRepository = new SupplierTenantRepository();
