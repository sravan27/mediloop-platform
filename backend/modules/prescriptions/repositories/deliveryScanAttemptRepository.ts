import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  DeliveryQrScanAttempt,
  DeliveryScanOutcome,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `delivery_qr_scan_attempts` (migration_070).
 *
 * Every scan attempt — successful or not — gets a row here. Drivers
 * trying to brute-force a token, an expired QR, a wrong provider
 * key: ALL of those land in this table so security/ops can
 * detect fraud patterns.
 *
 * We deliberately store ONLY the hash of the scanned token so this
 * audit trail does not become a token-recovery oracle even with
 * broad read access.
 */

const COLUMNS = `
  id::text                                AS id,
  delivery_id::text                       AS delivery_id,
  scanned_token_hash,
  outcome,
  delivery_provider_id::text              AS delivery_provider_id,
  driver_external_id,
  ip_address,
  user_agent,
  geo_lat,
  geo_lng,
  created_at
`;

export interface LogScanAttemptInput {
  deliveryId: string | null;
  scannedTokenHash: string;
  outcome: DeliveryScanOutcome;
  deliveryProviderId: string | null;
  driverExternalId: string | null;
  courierUserId?: string | null;
  scanActorSource?: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  geoLat: number | null;
  geoLng: number | null;
}

export class DeliveryScanAttemptRepository {
  /**
   * Record a single scan attempt. NEVER throws on bad input — if
   * persisting the audit row fails (rare), the caller should still
   * complete the user-visible response. The service therefore
   * wraps the call in a try/catch and logs at warn level.
   */
  async log(
    input: LogScanAttemptInput,
    runner: Querier = postgresService,
  ): Promise<DeliveryQrScanAttempt> {
    const { rows } = await runner.query(
      `INSERT INTO delivery_qr_scan_attempts (
         delivery_id,
         scanned_token_hash,
         outcome,
         delivery_provider_id,
         driver_external_id,
         courier_user_id,
         scan_actor_source,
         ip_address,
         user_agent,
         geo_lat,
         geo_lng
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::inet, $9, $10, $11)
       RETURNING ${COLUMNS}`,
      [
        input.deliveryId,
        input.scannedTokenHash,
        input.outcome,
        input.deliveryProviderId,
        input.driverExternalId,
        input.courierUserId ?? null,
        input.scanActorSource ?? null,
        input.ipAddress,
        input.userAgent,
        input.geoLat,
        input.geoLng,
      ],
    );
    if (rows.length === 0) {
      throw new Error("delivery_qr_scan_attempts.log: insert returned no row");
    }
    return rowToAttempt(rows[0] as Record<string, unknown>);
  }

  /**
   * Lookup helper used by tests + the future fraud-detection job.
   */
  async listByDeliveryId(
    deliveryId: string,
    runner: Querier = postgresService,
  ): Promise<DeliveryQrScanAttempt[]> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM delivery_qr_scan_attempts
        WHERE delivery_id = $1
        ORDER BY created_at ASC`,
      [deliveryId],
    );
    return (rows as Record<string, unknown>[]).map(rowToAttempt);
  }
}

export const deliveryScanAttemptRepository = new DeliveryScanAttemptRepository();

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function toNumber(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function rowToAttempt(row: Record<string, unknown>): DeliveryQrScanAttempt {
  return {
    id: String(row.id),
    deliveryId: row.delivery_id == null ? null : String(row.delivery_id),
    scannedTokenHash: String(row.scanned_token_hash),
    outcome: String(row.outcome) as DeliveryScanOutcome,
    deliveryProviderId: row.delivery_provider_id == null
      ? null
      : String(row.delivery_provider_id),
    driverExternalId: row.driver_external_id == null
      ? null
      : String(row.driver_external_id),
    ipAddress: row.ip_address == null ? null : String(row.ip_address),
    userAgent: row.user_agent == null ? null : String(row.user_agent),
    geoLat: toNumber(row.geo_lat),
    geoLng: toNumber(row.geo_lng),
    createdAt: toIso(row.created_at) ?? "",
  };
}
