import { postgresService } from "../../../shared/services/postgresService.ts";
import type {
  MarketplaceSupplierApiKeyRecord,
  MarketplaceSupplierApiKeyScope,
  ResolvedMarketplaceSupplierApiKey,
} from "../types/supplierDeveloper.ts";

function mapRow(row: Record<string, unknown>): MarketplaceSupplierApiKeyRecord {
  const prefix = String(row.key_prefix ?? "");
  return {
    id: String(row.id),
    sellerTenantId: String(row.seller_tenant_id),
    name: String(row.name),
    keyPrefix: prefix,
    maskedKey: prefix ? `${prefix}…` : "mlp_live_…",
    scopes: (row.scopes as string[]).map(String) as MarketplaceSupplierApiKeyScope[],
    status: String(row.status) as MarketplaceSupplierApiKeyRecord["status"],
    lastUsedAt: row.last_used_at == null ? null : String(row.last_used_at),
    expiresAt: row.expires_at == null ? null : String(row.expires_at),
    createdByUserId: row.created_by_user_id == null
      ? null
      : String(row.created_by_user_id),
    createdAt: String(row.created_at),
    revokedAt: row.revoked_at == null ? null : String(row.revoked_at),
  };
}

export class MarketplaceSupplierApiKeyRepository {
  async listForSeller(sellerTenantId: string): Promise<MarketplaceSupplierApiKeyRecord[]> {
    const { rows } = await postgresService.query(
      `SELECT id::text, seller_tenant_id::text, name, key_prefix, scopes, status,
              last_used_at::text, expires_at::text, created_by_user_id::text,
              created_at::text, revoked_at::text
       FROM marketplace.supplier_api_keys
       WHERE seller_tenant_id = $1::uuid
       ORDER BY created_at DESC`,
      [sellerTenantId],
    );
    return rows.map((r) => mapRow(r as Record<string, unknown>));
  }

  async verifyApiKey(
    keyHash: string,
  ): Promise<ResolvedMarketplaceSupplierApiKey | null> {
    const { rows } = await postgresService.query(
      `SELECT id::text, seller_tenant_id::text, scopes, status, expires_at
       FROM marketplace.supplier_api_keys
       WHERE key_hash = $1 AND status = 'active'
       LIMIT 1`,
      [keyHash],
    );
    if (!rows.length) return null;
    const row = rows[0] as Record<string, unknown>;
    if (row.expires_at != null && new Date(String(row.expires_at)) < new Date()) {
      await postgresService.query(
        `UPDATE marketplace.supplier_api_keys SET status = 'expired' WHERE id = $1::uuid`,
        [String(row.id)],
      );
      return null;
    }
    await postgresService.query(
      `UPDATE marketplace.supplier_api_keys
       SET last_used_at = now() WHERE id = $1::uuid`,
      [String(row.id)],
    ).catch(() => {});
    return {
      apiKeyId: String(row.id),
      sellerTenantId: String(row.seller_tenant_id),
      scopes: (row.scopes as string[]).map(String) as MarketplaceSupplierApiKeyScope[],
    };
  }

  async create(input: {
    sellerTenantId: string;
    name: string;
    keyPrefix: string;
    keyHash: string;
    scopes: MarketplaceSupplierApiKeyScope[];
    createdByUserId: string;
    expiresAt?: string | null;
  }): Promise<MarketplaceSupplierApiKeyRecord> {
    const { rows } = await postgresService.query(
      `INSERT INTO marketplace.supplier_api_keys (
         seller_tenant_id, name, key_prefix, key_hash, scopes, created_by_user_id, expires_at
       ) VALUES ($1::uuid, $2, $3, $4, $5::text[], $6::uuid, $7::timestamptz)
       RETURNING id::text, seller_tenant_id::text, name, key_prefix, scopes, status,
                 last_used_at::text, expires_at::text, created_by_user_id::text,
                 created_at::text, revoked_at::text`,
      [
        input.sellerTenantId,
        input.name,
        input.keyPrefix,
        input.keyHash,
        input.scopes,
        input.createdByUserId,
        input.expiresAt ?? null,
      ],
    );
    return mapRow(rows[0] as Record<string, unknown>);
  }

  async revoke(
    keyId: string,
    sellerTenantId: string,
  ): Promise<MarketplaceSupplierApiKeyRecord | null> {
    const { rows } = await postgresService.query(
      `UPDATE marketplace.supplier_api_keys
       SET status = 'revoked', revoked_at = now()
       WHERE id = $1::uuid AND seller_tenant_id = $2::uuid AND status = 'active'
       RETURNING id::text, seller_tenant_id::text, name, key_prefix, scopes, status,
                 last_used_at::text, expires_at::text, created_by_user_id::text,
                 created_at::text, revoked_at::text`,
      [keyId, sellerTenantId],
    );
    if (!rows.length) return null;
    return mapRow(rows[0] as Record<string, unknown>);
  }
}

export const marketplaceSupplierApiKeyRepository =
  new MarketplaceSupplierApiKeyRepository();
