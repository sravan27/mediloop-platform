import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  ResolvedSupplierApiKey,
  SupplierApiKeyRecord,
  SupplierApiKeyScope,
  SupplierApiKeyStatus,
} from "../types/supplierApiKey.ts";

type Querier = Pick<QueryRunner, "query">;

const COLUMNS = `
  id::text                   AS id,
  supplier_tenant_id::text   AS supplier_tenant_id,
  name,
  key_prefix,
  scopes,
  status,
  revoked_at,
  last_used_at,
  created_by_user_id::text   AS created_by_user_id,
  created_at,
  updated_at`;

function rowToRecord(row: Record<string, unknown>): SupplierApiKeyRecord {
  const scopes = row.scopes;
  const keyPrefix = row.key_prefix != null ? String(row.key_prefix) : null;
  return {
    id: String(row.id),
    supplierTenantId: String(row.supplier_tenant_id),
    name: String(row.name),
    keyPrefix,
    maskedKey: `${keyPrefix ?? "mlsup_"}****`,
    scopes: Array.isArray(scopes)
      ? (scopes as string[]).map(String) as SupplierApiKeyScope[]
      : [],
    status: String(row.status) as SupplierApiKeyStatus,
    revokedAt: row.revoked_at != null ? String(row.revoked_at) : null,
    lastUsedAt: row.last_used_at != null ? String(row.last_used_at) : null,
    createdByUserId: row.created_by_user_id != null
      ? String(row.created_by_user_id)
      : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class SupplierApiKeyRepository {
  async verifyApiKey(
    apiKeyHash: string,
    runner: Querier = postgresService,
  ): Promise<ResolvedSupplierApiKey | null> {
    const { rows } = await runner.query(
      `SELECT k.id::text AS api_key_id,
              k.supplier_tenant_id::text AS supplier_tenant_id,
              k.scopes,
              k.status AS key_status,
              k.revoked_at,
              st.status AS tenant_status
         FROM supplier_api_keys k
         INNER JOIN supplier_tenants st ON st.tenant_id = k.supplier_tenant_id
        WHERE k.api_key_hash = $1
        LIMIT 1`,
      [apiKeyHash],
    );
    if (rows.length === 0) return null;
    const row = rows[0] as Record<string, unknown>;
    if (String(row.key_status) !== "active") return null;
    if (row.revoked_at != null) return null;
    if (String(row.tenant_status) !== "active") return null;

    const apiKeyId = String(row.api_key_id);
    runner.query(
      `UPDATE supplier_api_keys SET last_used_at = now(), updated_at = now() WHERE id = $1`,
      [apiKeyId],
    ).catch((err) => {
      console.warn(
        `[supplierApiKeyRepository] last_used_at update failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    });

    const scopes = row.scopes;
    return {
      apiKeyId,
      supplierTenantId: String(row.supplier_tenant_id),
      scopes: Array.isArray(scopes)
        ? (scopes as string[]).map(String) as SupplierApiKeyScope[]
        : [],
    };
  }

  async listForSupplier(
    supplierTenantId: string,
    runner: Querier = postgresService,
  ): Promise<SupplierApiKeyRecord[]> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM supplier_api_keys
        WHERE supplier_tenant_id = $1
        ORDER BY created_at DESC`,
      [supplierTenantId],
    );
    return (rows as Record<string, unknown>[]).map(rowToRecord);
  }

  async create(
    input: {
      supplierTenantId: string;
      name: string;
      keyPrefix: string;
      apiKeyHash: string;
      scopes: SupplierApiKeyScope[];
      createdByUserId: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<SupplierApiKeyRecord> {
    const { rows } = await runner.query(
      `INSERT INTO supplier_api_keys (
         supplier_tenant_id, name, key_prefix, api_key_hash, scopes, created_by_user_id
       )
       VALUES ($1, $2, $3, $4, $5::text[], $6)
       RETURNING ${COLUMNS}`,
      [
        input.supplierTenantId,
        input.name,
        input.keyPrefix,
        input.apiKeyHash,
        input.scopes,
        input.createdByUserId,
      ],
    );
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  async revoke(
    apiKeyId: string,
    supplierTenantId: string,
    runner: Querier = postgresService,
  ): Promise<SupplierApiKeyRecord | null> {
    const { rows } = await runner.query(
      `UPDATE supplier_api_keys
          SET status = 'revoked',
              revoked_at = now(),
              updated_at = now()
        WHERE id = $1
          AND supplier_tenant_id = $2
          AND status = 'active'
       RETURNING ${COLUMNS}`,
      [apiKeyId, supplierTenantId],
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }
}

export const supplierApiKeyRepository = new SupplierApiKeyRepository();
