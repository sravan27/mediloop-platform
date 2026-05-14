import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  Delivery,
  DeliveryFailureReason,
  DeliveryRecipientType,
  DeliveryStatus,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `deliveries` (migration_070).
 *
 * Scope (Phase 2 PR 8):
 *   - create         — INSERT a delivery for a freshly-sealed package.
 *                      Token-hash unique index is the racer detector.
 *   - findById       — read by service.
 *   - findByTokenHash — hot path of the driver scan endpoint.
 *   - findByPackageId — service uses to surface the delivery on
 *                       `GET /packages/:id`.
 *   - markPickedUp / markDelivered / markFailed — guarded
 *                      transitions matching the scan intents.
 *
 * No tenant lookups / role checks here — that all lives in the
 * service. Repository is pure SQL.
 */

const COLUMNS = `
  id::text                              AS id,
  order_id::text                        AS order_id,
  package_id::text                      AS package_id,
  delivery_provider_id::text            AS delivery_provider_id,
  status,
  delivery_verification_token_hash,
  token_expires_at,
  delivery_qr_file_id::text             AS delivery_qr_file_id,
  recipient_type,
  recipient_name,
  recipient_verified_at,
  picked_up_at,
  delivered_at,
  failed_at,
  failure_reason,
  metadata,
  created_at,
  updated_at
`;

export interface CreateDeliveryRow {
  orderId: string;
  packageId: string;
  deliveryVerificationTokenHash: string;
  tokenExpiresAt: string;
  recipientType: DeliveryRecipientType;
  recipientName: string | null;
  metadata: Record<string, unknown>;
}

export class DeliveryRepository {
  async create(
    input: CreateDeliveryRow,
    runner: Querier = postgresService,
  ): Promise<Delivery> {
    const { rows } = await runner.query(
      `INSERT INTO deliveries (
         order_id,
         package_id,
         status,
         delivery_verification_token_hash,
         token_expires_at,
         recipient_type,
         recipient_name,
         metadata
       )
       VALUES ($1, $2, 'pending_assignment', $3, $4, $5, $6, $7::jsonb)
       RETURNING ${COLUMNS}`,
      [
        input.orderId,
        input.packageId,
        input.deliveryVerificationTokenHash,
        input.tokenExpiresAt,
        input.recipientType,
        input.recipientName,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    if (rows.length === 0) {
      throw new Error("deliveries.create: insert returned no row");
    }
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }

  async findById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS} FROM deliveries WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }

  async findByPackageId(
    packageId: string,
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM deliveries
        WHERE package_id = $1
        ORDER BY created_at DESC
        LIMIT 1`,
      [packageId],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }

  /**
   * Hot path: driver scans a QR; we hash the plaintext token and
   * look the delivery up. Expiry / single-use is enforced at the
   * service layer (we want to log "expired" scans separately).
   */
  async findByTokenHash(
    tokenHash: string,
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM deliveries
        WHERE delivery_verification_token_hash = $1
        LIMIT 1`,
      [tokenHash],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }

  /**
   * pending_assignment | assigned -> picked_up.
   * Stamps delivery_provider_id (from the API key) and
   * picked_up_at.
   *
   * Guarded WHERE status IN (pending_assignment, assigned) so:
   *   - a duplicate pickup scan returns null and the service
   *     surfaces 409 already_picked_up
   *   - a scan against a delivered / failed / returned row
   *     never re-opens the lifecycle
   */
  async markPickedUp(
    input: {
      deliveryId: string;
      deliveryProviderId: string;
    },
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `UPDATE deliveries
          SET status               = 'picked_up',
              delivery_provider_id = $2,
              picked_up_at         = now()
        WHERE id = $1
          AND status IN ('pending_assignment', 'assigned')
        RETURNING ${COLUMNS}`,
      [input.deliveryId, input.deliveryProviderId],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }

  /**
   * picked_up | in_transit -> delivered.
   * Stamps recipient info + delivered_at.
   */
  async markDelivered(
    input: {
      deliveryId: string;
      recipientType: DeliveryRecipientType;
      recipientName: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `UPDATE deliveries
          SET status                = 'delivered',
              delivered_at          = now(),
              recipient_verified_at = now(),
              recipient_type        = $2,
              recipient_name        = $3
        WHERE id = $1
          AND status IN ('picked_up', 'in_transit')
        RETURNING ${COLUMNS}`,
      [input.deliveryId, input.recipientType, input.recipientName],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }

  /**
   * Pre-pickup (`pending_assignment` | `assigned`) -> `returned_to_pharmacy`.
   *
   * Used by PR 8's re-seal flow to invalidate a stale delivery whose
   * token has expired: the package was never handed to a driver, so
   * "returned" is closer semantically than "failed" (no failure
   * happened — the QR just timed out and ops minted a new one).
   *
   * Refuses to fire on `picked_up` / `in_transit` / `delivered` /
   * `failed` / already-`returned_to_pharmacy` rows.
   */
  async markReturnedToPharmacy(
    input: { deliveryId: string },
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `UPDATE deliveries
          SET status = 'returned_to_pharmacy'
        WHERE id = $1
          AND status IN ('pending_assignment', 'assigned')
        RETURNING ${COLUMNS}`,
      [input.deliveryId],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }

  /**
   * Any open status -> failed. Stamps failed_at + failure_reason.
   */
  async markFailed(
    input: {
      deliveryId: string;
      failureReason: DeliveryFailureReason;
    },
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `UPDATE deliveries
          SET status         = 'failed',
              failed_at      = now(),
              failure_reason = $2
        WHERE id = $1
          AND status IN ('pending_assignment', 'assigned', 'picked_up', 'in_transit')
        RETURNING ${COLUMNS}`,
      [input.deliveryId, input.failureReason],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }
}

export const deliveryRepository = new DeliveryRepository();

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

function rowToDelivery(row: Record<string, unknown>): Delivery {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    packageId: String(row.package_id),
    deliveryProviderId: row.delivery_provider_id == null
      ? null
      : String(row.delivery_provider_id),
    status: String(row.status) as DeliveryStatus,
    deliveryVerificationTokenHash: String(row.delivery_verification_token_hash),
    tokenExpiresAt: toIso(row.token_expires_at) ?? "",
    deliveryQrFileId: row.delivery_qr_file_id == null
      ? null
      : String(row.delivery_qr_file_id),
    recipientType: String(row.recipient_type) as DeliveryRecipientType,
    recipientName: row.recipient_name == null ? null : String(row.recipient_name),
    recipientVerifiedAt: toIso(row.recipient_verified_at),
    pickedUpAt: toIso(row.picked_up_at),
    deliveredAt: toIso(row.delivered_at),
    failedAt: toIso(row.failed_at),
    failureReason: row.failure_reason == null
      ? null
      : (String(row.failure_reason) as DeliveryFailureReason),
    metadata: parseJson(row.metadata),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}
