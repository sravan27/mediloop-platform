import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  PaymentProvider,
  PaymentProviderRecord,
  PaymentProviderRecordKind,
  PaymentProviderRecordStatus,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `payment_provider_records` (migration_075).
 * PR 6a scope:
 *   - findOpenForOrder        — the "currently active" session for
 *                               an order (status in
 *                               requires_action/pending/authorized).
 *                               Partial unique index from
 *                               migration_080 guarantees at most
 *                               one such row per order.
 *   - create                  — INSERT a new pending row. The
 *                               unique index is the racer-detector;
 *                               concurrent inserts trip 23505 ->
 *                               service raises 409 concurrent_payment_request.
 *   - markCancelled           — flip an open row to `cancelled`.
 *                               Guarded WHERE id=$1 AND status IN
 *                               (requires_action,pending,authorized)
 *                               so a stale UI replay can't bring a
 *                               settled row back.
 *   - findById                — read for handlers / debug.
 *
 * The webhook PR (6b) will add markSucceeded / markFailed /
 * markRefunded methods. Kept out of this file deliberately so the
 * outbound-side PR remains narrowly scoped.
 *
 * Repository stays infrastructural: no role checks, no audit, no
 * outbox. All policy lives in OrderPaymentService.
 */

const COLUMNS = `
  id::text                              AS id,
  order_id::text                        AS order_id,
  patient_id::text                      AS patient_id,
  pharmacy_tenant_id::text              AS pharmacy_tenant_id,
  provider,
  provider_record_id,
  provider_record_kind,
  status,
  amount,
  refunded_amount,
  currency_code,
  metadata,
  authorized_at,
  succeeded_at,
  failed_at,
  cancelled_at,
  refunded_at,
  created_at,
  updated_at
`;

const OPEN_STATUSES: ReadonlyArray<PaymentProviderRecordStatus> = [
  "requires_action",
  "pending",
  "authorized",
];

export class PaymentProviderRecordRepository {
  /**
   * Returns the single OPEN payment_provider_records row for the
   * given order, or null when none. "Open" = status in
   * (requires_action, pending, authorized) — the partial unique
   * index from migration_080 guarantees at most one such row.
   */
  async findOpenForOrder(
    orderId: string,
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM payment_provider_records
        WHERE order_id = $1
          AND status IN ('requires_action', 'pending', 'authorized')
        LIMIT 1`,
      [orderId],
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  async findById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM payment_provider_records
        WHERE id = $1
        LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  async create(
    input: {
      orderId: string;
      patientId: string;
      pharmacyTenantId: string;
      provider: PaymentProvider;
      providerRecordId: string;
      providerRecordKind: PaymentProviderRecordKind;
      status: PaymentProviderRecordStatus;
      amount: number;
      currencyCode: string;
      metadata: Record<string, unknown>;
    },
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord> {
    const { rows } = await runner.query(
      `INSERT INTO payment_provider_records (
         order_id,
         patient_id,
         pharmacy_tenant_id,
         provider,
         provider_record_id,
         provider_record_kind,
         status,
         amount,
         currency_code,
         metadata
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       RETURNING ${COLUMNS}`,
      [
        input.orderId,
        input.patientId,
        input.pharmacyTenantId,
        input.provider,
        input.providerRecordId,
        input.providerRecordKind,
        input.status,
        input.amount,
        input.currencyCode,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  /**
   * Flip an open row to `cancelled`. Returns null when no row
   * matched (already settled / wrong id); caller decides whether
   * that's an error.
   *
   * We deliberately allow cancelling any open status (not just
   * `pending`) so a renewal can preempt a session the provider
   * has bumped to `authorized` but the patient hasn't completed.
   */
  async markCancelled(
    id: string,
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord | null> {
    const { rows } = await runner.query(
      `UPDATE payment_provider_records
          SET status       = 'cancelled',
              cancelled_at = now()
        WHERE id = $1
          AND status IN ('requires_action', 'pending', 'authorized')
        RETURNING ${COLUMNS}`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }
}

export const paymentProviderRecordRepository =
  new PaymentProviderRecordRepository();

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function toNumber(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  const n = Number.parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

function parseMetadata(v: unknown): Record<string, unknown> {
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

function rowToRecord(row: Record<string, unknown>): PaymentProviderRecord {
  return {
    id: String(row.id),
    orderId: row.order_id == null ? null : String(row.order_id),
    patientId: row.patient_id == null ? null : String(row.patient_id),
    pharmacyTenantId: row.pharmacy_tenant_id == null
      ? null
      : String(row.pharmacy_tenant_id),
    provider: String(row.provider) as PaymentProvider,
    providerRecordId: String(row.provider_record_id),
    providerRecordKind: String(
      row.provider_record_kind,
    ) as PaymentProviderRecordKind,
    status: String(row.status) as PaymentProviderRecordStatus,
    amount: toNumber(row.amount),
    refundedAmount: toNumber(row.refunded_amount),
    currencyCode: String(row.currency_code),
    metadata: parseMetadata(row.metadata),
    authorizedAt: toIso(row.authorized_at),
    succeededAt: toIso(row.succeeded_at),
    failedAt: toIso(row.failed_at),
    cancelledAt: toIso(row.cancelled_at),
    refundedAt: toIso(row.refunded_at),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}

export { OPEN_STATUSES as OPEN_PAYMENT_RECORD_STATUSES };
