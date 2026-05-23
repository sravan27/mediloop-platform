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
  assigned_courier_user_id::text        AS assigned_courier_user_id,
  assigned_by_user_id::text             AS assigned_by_user_id,
  assigned_at,
  assignment_confirmed_at,
  service_level,
  promised_by,
  sla_accepted_at,
  sla_status,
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

const JOINED_DELIVERY_COLUMNS = `
  d.id::text                              AS id,
  d.order_id::text                        AS order_id,
  d.package_id::text                      AS package_id,
  d.delivery_provider_id::text            AS delivery_provider_id,
  d.assigned_courier_user_id::text        AS assigned_courier_user_id,
  d.assigned_by_user_id::text             AS assigned_by_user_id,
  d.assigned_at,
  d.assignment_confirmed_at,
  d.service_level,
  d.promised_by,
  d.sla_accepted_at,
  d.sla_status,
  d.status,
  d.delivery_verification_token_hash,
  d.token_expires_at,
  d.delivery_qr_file_id::text             AS delivery_qr_file_id,
  d.recipient_type,
  d.recipient_name,
  d.recipient_verified_at,
  d.picked_up_at,
  d.delivered_at,
  d.failed_at,
  d.failure_reason,
  d.metadata,
  d.created_at,
  d.updated_at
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

  async findIdByOrderId(
    orderId: string,
    runner: Querier = postgresService,
  ): Promise<string | null> {
    const { rows } = await runner.query(
      `SELECT id::text AS id
         FROM deliveries
        WHERE order_id = $1::uuid
        ORDER BY created_at DESC
        LIMIT 1`,
      [orderId],
    );
    if (!rows.length) return null;
    return String((rows[0] as { id: string }).id);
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

  /**
   * pending_assignment -> assigned for a delivery provider.
   */
  async assignToProvider(
    input: {
      deliveryId: string;
      deliveryProviderId: string;
    },
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `UPDATE deliveries
          SET status = 'assigned',
              delivery_provider_id = $2
        WHERE id = $1
          AND status = 'pending_assignment'
          AND (delivery_provider_id IS NULL OR delivery_provider_id = $2)
        RETURNING ${COLUMNS}`,
      [input.deliveryId, input.deliveryProviderId],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }

  /**
   * Assign delivery to provider + courier with SLA fields.
   */
  async assignToCourier(
    input: {
      deliveryId: string;
      deliveryProviderId: string;
      courierUserId: string;
      assignedByUserId: string;
      serviceLevel: string;
      promisedBy: string;
      slaAcceptedAt: string;
    },
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `UPDATE deliveries
          SET status = 'assigned',
              delivery_provider_id = $2,
              assigned_courier_user_id = $3,
              assigned_by_user_id = $4,
              assigned_at = now(),
              assignment_confirmed_at = NULL,
              service_level = $5,
              promised_by = $6::timestamptz,
              sla_accepted_at = $7::timestamptz,
              sla_status = 'on_track'
        WHERE id = $1
          AND status = 'pending_assignment'
          AND (delivery_provider_id IS NULL OR delivery_provider_id = $2)
        RETURNING ${COLUMNS}`,
      [
        input.deliveryId,
        input.deliveryProviderId,
        input.courierUserId,
        input.assignedByUserId,
        input.serviceLevel,
        input.promisedBy,
        input.slaAcceptedAt,
      ],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }

  async confirmCourierAssignment(
    input: {
      deliveryId: string;
      courierUserId: string;
      deliveryProviderId: string;
    },
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `UPDATE deliveries
          SET assignment_confirmed_at = now()
        WHERE id = $1
          AND delivery_provider_id = $3
          AND assigned_courier_user_id = $2
          AND status = 'assigned'
          AND assignment_confirmed_at IS NULL
        RETURNING ${COLUMNS}`,
      [input.deliveryId, input.courierUserId, input.deliveryProviderId],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }

  async refreshSlaStatus(
    deliveryId: string,
    slaStatus: string,
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE deliveries SET sla_status = $2 WHERE id = $1`,
      [deliveryId, slaStatus],
    );
  }

  /**
   * picked_up -> in_transit (dashboard manual step between scan pickup and deliver).
   */
  async markInTransit(
    input: {
      deliveryId: string;
      deliveryProviderId: string;
    },
    runner: Querier = postgresService,
  ): Promise<Delivery | null> {
    const { rows } = await runner.query(
      `UPDATE deliveries
          SET status = 'in_transit'
        WHERE id = $1
          AND delivery_provider_id = $2
          AND status = 'picked_up'
        RETURNING ${COLUMNS}`,
      [input.deliveryId, input.deliveryProviderId],
    );
    if (rows.length === 0) return null;
    return rowToDelivery(rows[0] as Record<string, unknown>);
  }
}

// ---------------------------------------------------------------------------
// Operational list rows (joined with package + pharmacy tenant name)
// ---------------------------------------------------------------------------

export interface DeliveryOperationalDbRow {
  delivery: Delivery;
  packageReference: string;
  packageStatus: string;
  pharmacyTenantName: string;
  packageMetadata: Record<string, unknown>;
  assignedCourierDisplayName: string | null;
}

export class DeliveryOperationalQueryRepository {
  async findOperationalRowById(
    deliveryId: string,
    runner: Querier = postgresService,
  ): Promise<DeliveryOperationalDbRow | null> {
    const { rows } = await runner.query(
      `SELECT ${JOINED_DELIVERY_COLUMNS},
              p.package_reference,
              p.status AS package_status,
              p.metadata AS package_metadata,
              COALESCE(t.name, 'Pharmacy') AS pharmacy_tenant_name,
              c.display_name AS assigned_courier_display_name
         FROM deliveries d
         JOIN packages p ON p.id = d.package_id
         JOIN public.tenants t ON t.id = p.pharmacy_tenant_id
         LEFT JOIN delivery_couriers c
           ON c.delivery_provider_id = d.delivery_provider_id
          AND c.user_id = d.assigned_courier_user_id
        WHERE d.id = $1::uuid
        LIMIT 1`,
      [deliveryId],
    );
    if (!rows.length) return null;
    return mapOperationalRow(rows[0] as Record<string, unknown>);
  }

  async listOperationalForProvider(
    input: {
      deliveryProviderId: string;
      queue: string;
      limit: number;
    },
    runner: Querier = postgresService,
  ): Promise<DeliveryOperationalDbRow[]> {
    const queueFilter = buildQueueSql(input.queue, 2);
    const limitParam = queueFilter.nextParam;
    const { rows } = await runner.query(
      `SELECT ${JOINED_DELIVERY_COLUMNS},
              p.package_reference,
              p.status AS package_status,
              p.metadata AS package_metadata,
              COALESCE(t.name, 'Pharmacy') AS pharmacy_tenant_name,
              c.display_name AS assigned_courier_display_name
         FROM deliveries d
         JOIN packages p ON p.id = d.package_id
         JOIN public.tenants t ON t.id = p.pharmacy_tenant_id
         LEFT JOIN delivery_couriers c
           ON c.delivery_provider_id = d.delivery_provider_id
          AND c.user_id = d.assigned_courier_user_id
        WHERE p.status IN ('sealed', 'picked_up', 'delivered', 'returned')
          AND (
            d.delivery_provider_id = $1::uuid
            OR (
              d.delivery_provider_id IS NULL
              AND d.status = 'pending_assignment'
              AND p.status = 'sealed'
            )
          )
          ${queueFilter.sql}
        ORDER BY d.updated_at DESC
        LIMIT $${limitParam}`,
      [input.deliveryProviderId, ...queueFilter.params, input.limit],
    );
    return rows.map((row) =>
      mapOperationalRow(row as Record<string, unknown>)
    );
  }
}

function buildQueueSql(
  queue: string,
  startParam: number,
): { sql: string; params: unknown[]; nextParam: number } {
  if (queue === "all") {
    return { sql: "", params: [], nextParam: startParam + 1 };
  }
  let sql = "";
  const params: unknown[] = [];
  let p = startParam;

  switch (queue) {
    case "ready_for_pickup":
      sql =
        ` AND d.status IN ('pending_assignment', 'assigned') AND p.status = 'sealed'`;
      break;
    case "assigned":
      sql = ` AND d.status = 'assigned'`;
      break;
    case "in_transit":
      sql = ` AND d.status IN ('picked_up', 'in_transit')`;
      break;
    case "completed":
      sql =
        ` AND d.status IN ('delivered', 'failed', 'returned_to_pharmacy')`;
      break;
    default:
      break;
  }

  return { sql, params, nextParam: p + 1 };
}

function mapOperationalRow(row: Record<string, unknown>): DeliveryOperationalDbRow {
  const delivery = rowToDelivery(row);
  return {
    delivery,
    packageReference: String(row.package_reference),
    packageStatus: String(row.package_status),
    pharmacyTenantName: String(row.pharmacy_tenant_name),
    packageMetadata: parseJson(row.package_metadata),
    assignedCourierDisplayName: row.assigned_courier_display_name == null
      ? null
      : String(row.assigned_courier_display_name),
  };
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
    assignedCourierUserId: row.assigned_courier_user_id == null
      ? null
      : String(row.assigned_courier_user_id),
    assignedByUserId: row.assigned_by_user_id == null
      ? null
      : String(row.assigned_by_user_id),
    assignedAt: toIso(row.assigned_at),
    assignmentConfirmedAt: toIso(row.assignment_confirmed_at),
    serviceLevel: row.service_level == null ? null : String(row.service_level),
    promisedBy: toIso(row.promised_by),
    slaAcceptedAt: toIso(row.sla_accepted_at),
    slaStatus: row.sla_status == null ? null : String(row.sla_status),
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
