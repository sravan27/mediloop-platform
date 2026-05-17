import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  PharmacySupplierRelationship,
  PharmacySupplierRelationshipStatus,
} from "../types/supplier.ts";

type Querier = Pick<QueryRunner, "query">;

function mapRow(row: Record<string, unknown>): PharmacySupplierRelationship {
  return {
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    supplierTenantId: String(row.supplier_tenant_id),
    status: String(row.status) as PharmacySupplierRelationshipStatus,
    buyerAccountCode: row.buyer_account_code != null
      ? String(row.buyer_account_code)
      : null,
    requestedByUserId: row.requested_by_user_id != null
      ? String(row.requested_by_user_id)
      : null,
    approvedByUserId: row.approved_by_user_id != null
      ? String(row.approved_by_user_id)
      : null,
    requestedAt: String(row.requested_at),
    approvedAt: row.approved_at != null ? String(row.approved_at) : null,
    suspendedAt: row.suspended_at != null ? String(row.suspended_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class PharmacySupplierRelationshipRepository {
  async findByPair(
    pharmacyTenantId: string,
    supplierTenantId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacySupplierRelationship | null> {
    const { rows } = await runner.query(
      `SELECT pharmacy_tenant_id, supplier_tenant_id, status, buyer_account_code,
              requested_by_user_id, approved_by_user_id,
              requested_at, approved_at, suspended_at, created_at, updated_at
       FROM pharmacy_supplier_relationships
       WHERE pharmacy_tenant_id = $1 AND supplier_tenant_id = $2`,
      [pharmacyTenantId, supplierTenantId],
    );
    if (rows.length === 0) return null;
    return mapRow(rows[0] as Record<string, unknown>);
  }

  async isActiveRelationship(
    pharmacyTenantId: string,
    supplierTenantId: string,
    runner: Querier = postgresService,
  ): Promise<boolean> {
    const rel = await this.findByPair(pharmacyTenantId, supplierTenantId, runner);
    return rel?.status === "active";
  }

  async listForSupplier(
    supplierTenantId: string,
    options: { status?: PharmacySupplierRelationshipStatus } = {},
    runner: Querier = postgresService,
  ): Promise<PharmacySupplierRelationship[]> {
    const params: unknown[] = [supplierTenantId];
    let statusClause = "";
    if (options.status) {
      params.push(options.status);
      statusClause = ` AND status = $${params.length}`;
    }
    const { rows } = await runner.query(
      `SELECT pharmacy_tenant_id, supplier_tenant_id, status, buyer_account_code,
              requested_by_user_id, approved_by_user_id,
              requested_at, approved_at, suspended_at, created_at, updated_at
       FROM pharmacy_supplier_relationships
       WHERE supplier_tenant_id = $1${statusClause}
       ORDER BY created_at DESC`,
      params,
    );
    return rows.map((row) => mapRow(row as Record<string, unknown>));
  }

  async listForPharmacy(
    pharmacyTenantId: string,
    options: { status?: PharmacySupplierRelationshipStatus } = {},
    runner: Querier = postgresService,
  ): Promise<PharmacySupplierRelationship[]> {
    const params: unknown[] = [pharmacyTenantId];
    let statusClause = "";
    if (options.status) {
      params.push(options.status);
      statusClause = ` AND status = $${params.length}`;
    }
    const { rows } = await runner.query(
      `SELECT pharmacy_tenant_id, supplier_tenant_id, status, buyer_account_code,
              requested_by_user_id, approved_by_user_id,
              requested_at, approved_at, suspended_at, created_at, updated_at
       FROM pharmacy_supplier_relationships
       WHERE pharmacy_tenant_id = $1${statusClause}
       ORDER BY created_at DESC`,
      params,
    );
    return rows.map((row) => mapRow(row as Record<string, unknown>));
  }

  async upsertPending(
    input: {
      pharmacyTenantId: string;
      supplierTenantId: string;
      buyerAccountCode?: string | null;
      requestedByUserId?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacySupplierRelationship> {
    const { rows } = await runner.query(
      `INSERT INTO pharmacy_supplier_relationships (
         pharmacy_tenant_id, supplier_tenant_id, status,
         buyer_account_code, requested_by_user_id, requested_at
       ) VALUES ($1, $2, 'pending', $3, $4, now())
       ON CONFLICT (pharmacy_tenant_id, supplier_tenant_id)
       DO UPDATE SET
         buyer_account_code = COALESCE(EXCLUDED.buyer_account_code, pharmacy_supplier_relationships.buyer_account_code),
         requested_by_user_id = COALESCE(EXCLUDED.requested_by_user_id, pharmacy_supplier_relationships.requested_by_user_id),
         updated_at = now()
       RETURNING pharmacy_tenant_id, supplier_tenant_id, status, buyer_account_code,
                 requested_by_user_id, approved_by_user_id,
                 requested_at, approved_at, suspended_at, created_at, updated_at`,
      [
        input.pharmacyTenantId,
        input.supplierTenantId,
        input.buyerAccountCode ?? null,
        input.requestedByUserId ?? null,
      ],
    );
    return mapRow(rows[0] as Record<string, unknown>);
  }
}

export const pharmacySupplierRelationshipRepository =
  new PharmacySupplierRelationshipRepository();
