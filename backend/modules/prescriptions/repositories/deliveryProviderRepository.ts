import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  DeliveryProvider,
  DeliveryProviderApiKey,
  DeliveryProviderApiKeyStatus,
  DeliveryProviderStatus,
  ResolvedDeliveryProvider,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `delivery_providers` + `delivery_provider_api_keys`
 * (migration_082).
 *
 * The hot path is `verifyApiKey(hash)` which is called on every
 * request to `POST /api/delivery/scan`. We:
 *
 *   1. SELECT the api_key row by exact hash match
 *   2. JOIN against delivery_providers to make sure the provider
 *      is `active` (a suspended provider invalidates every key)
 *   3. UPDATE last_used_at on the key
 *   4. Return the resolved (providerId, apiKeyId) tuple
 *
 * If the key row has `status='revoked'`, `revoked_at IS NOT NULL`,
 * or `expires_at < now()`, the verify returns `null` and the route
 * logs a scan attempt with outcome='invalid'.
 *
 * Insert helpers are intentionally minimal — the admin-side
 * "mint key" flow is out of scope for PR 8. We expose
 * `createProvider` / `createApiKey` mainly for tests + a future
 * admin CLI.
 */

const PROVIDER_COLUMNS = `
  id::text       AS id,
  name,
  status,
  metadata,
  created_at,
  updated_at
`;

const API_KEY_COLUMNS = `
  id::text                       AS id,
  delivery_provider_id::text     AS delivery_provider_id,
  name,
  api_key_hash,
  status,
  revoked_at,
  last_used_at,
  expires_at,
  created_at,
  updated_at
`;

export class DeliveryProviderRepository {
  /**
   * Verify a presented API key hash. Returns the resolved provider
   * + key ids on success, null when the key is unknown, revoked,
   * expired, or its provider is not active.
   *
   * Side effect: stamps `last_used_at` on the key row so ops can
   * see which keys are live.
   */
  async verifyApiKey(
    apiKeyHash: string,
    runner: Querier = postgresService,
  ): Promise<ResolvedDeliveryProvider | null> {
    const { rows } = await runner.query(
      `SELECT k.id::text             AS api_key_id,
              k.delivery_provider_id::text AS provider_id,
              k.status               AS key_status,
              k.revoked_at,
              k.expires_at,
              p.status               AS provider_status
         FROM delivery_provider_api_keys k
         JOIN delivery_providers p ON p.id = k.delivery_provider_id
        WHERE k.api_key_hash = $1
        LIMIT 1`,
      [apiKeyHash],
    );
    if (rows.length === 0) return null;
    const row = rows[0] as Record<string, unknown>;

    if (String(row.key_status) !== "active") return null;
    if (row.revoked_at != null) return null;
    if (String(row.provider_status) !== "active") return null;

    const expiresAt = row.expires_at;
    if (expiresAt != null) {
      const expiry = expiresAt instanceof Date
        ? expiresAt.getTime()
        : new Date(String(expiresAt)).getTime();
      if (Number.isFinite(expiry) && expiry <= Date.now()) return null;
    }

    // Best-effort stamp; never fail the verify because of this.
    runner.query(
      `UPDATE delivery_provider_api_keys
          SET last_used_at = now()
        WHERE id = $1`,
      [String(row.api_key_id)],
    ).catch((err) => {
      console.warn(
        `[deliveryProviderRepository] last_used_at update failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    });

    return {
      providerId: String(row.provider_id),
      apiKeyId: String(row.api_key_id),
    };
  }

  async findProviderById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<DeliveryProvider | null> {
    const { rows } = await runner.query(
      `SELECT ${PROVIDER_COLUMNS}
         FROM delivery_providers
        WHERE id = $1
        LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToProvider(rows[0] as Record<string, unknown>);
  }

  /**
   * Test / admin helper — inserts a provider row.
   */
  async createProvider(
    input: { name: string; status?: DeliveryProviderStatus },
    runner: Querier = postgresService,
  ): Promise<DeliveryProvider> {
    const { rows } = await runner.query(
      `INSERT INTO delivery_providers (name, status)
       VALUES ($1, $2)
       RETURNING ${PROVIDER_COLUMNS}`,
      [input.name, input.status ?? "active"],
    );
    return rowToProvider(rows[0] as Record<string, unknown>);
  }

  /**
   * Test / admin helper — inserts a hashed API key for a provider.
   * The caller is responsible for hashing the raw key with the
   * same algorithm used at verify time (SHA-256 hex).
   */
  async createApiKey(
    input: {
      deliveryProviderId: string;
      name: string;
      apiKeyHash: string;
      expiresAt?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<DeliveryProviderApiKey> {
    const { rows } = await runner.query(
      `INSERT INTO delivery_provider_api_keys (
         delivery_provider_id, name, api_key_hash, expires_at
       )
       VALUES ($1, $2, $3, $4)
       RETURNING ${API_KEY_COLUMNS}`,
      [
        input.deliveryProviderId,
        input.name,
        input.apiKeyHash,
        input.expiresAt ?? null,
      ],
    );
    return rowToApiKey(rows[0] as Record<string, unknown>);
  }
}

export const deliveryProviderRepository = new DeliveryProviderRepository();

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function parseJson(v: unknown): Record<string, unknown> {
  if (v == null) return {};
  if (typeof v === "object") return v as Record<string, unknown>;
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      return typeof parsed === "object" && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return {};
}

function rowToProvider(row: Record<string, unknown>): DeliveryProvider {
  return {
    id: String(row.id),
    name: String(row.name),
    status: String(row.status) as DeliveryProviderStatus,
    metadata: parseJson(row.metadata),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}

function rowToApiKey(row: Record<string, unknown>): DeliveryProviderApiKey {
  return {
    id: String(row.id),
    deliveryProviderId: String(row.delivery_provider_id),
    name: String(row.name),
    apiKeyHash: String(row.api_key_hash),
    status: String(row.status) as DeliveryProviderApiKeyStatus,
    revokedAt: toIso(row.revoked_at),
    lastUsedAt: toIso(row.last_used_at),
    expiresAt: toIso(row.expires_at),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}
