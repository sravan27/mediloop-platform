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

  // --------------------------------------------------------------
  // PR 6b — webhook lifecycle methods.
  //
  // All three transitions below share the same shape: a guarded
  // UPDATE that only matches if the row is currently open. That
  // makes them safe to call from a re-delivered webhook — a second
  // `payment_intent.succeeded` for the same record finds status
  // already `succeeded` and returns null (no rows). The service
  // treats null as a no-op (already terminal). This is the same
  // pattern as markCancelled.
  // --------------------------------------------------------------

  /**
   * Flip an open row to `succeeded`. Sets succeeded_at = now().
   * Optionally records the provider's payment-intent id in
   * metadata (Stripe sends the PI id on
   * `checkout.session.completed`; we want it for later
   * reconciliation / refund flows).
   *
   * Returns null when no row matched — interpreted by the service
   * as "already succeeded or cancelled" and treated as a no-op.
   */
  async markSucceeded(
    id: string,
    options: { paymentIntentId?: string | null } = {},
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord | null> {
    // jsonb_set is null-safe: if metadata is null/empty, the
    // result is `{"paymentIntentId": "pi_..."}`. We only patch
    // when an id was given; otherwise leave metadata untouched.
    const patchClause = options.paymentIntentId
      ? `, metadata = COALESCE(metadata, '{}'::jsonb)
                       || jsonb_build_object('paymentIntentId', $2::text)`
      : "";
    const params: unknown[] = [id];
    if (options.paymentIntentId) params.push(options.paymentIntentId);

    const { rows } = await runner.query(
      `UPDATE payment_provider_records
          SET status       = 'succeeded',
              succeeded_at = now()
              ${patchClause}
        WHERE id = $1
          AND status IN ('requires_action', 'pending', 'authorized')
        RETURNING ${COLUMNS}`,
      params,
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  /**
   * Flip an open row to `failed`. Sets failed_at = now() and
   * stamps a short failure reason into metadata under
   * `failureReason` (e.g. "card_declined", "expired_card") so
   * patient-side UI can surface a hint without round-tripping to
   * Stripe.
   *
   * Returns null when no row matched.
   */
  async markFailed(
    id: string,
    options: { failureReason?: string | null } = {},
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord | null> {
    const patchClause = options.failureReason
      ? `, metadata = COALESCE(metadata, '{}'::jsonb)
                       || jsonb_build_object('failureReason', $2::text)`
      : "";
    const params: unknown[] = [id];
    if (options.failureReason) params.push(options.failureReason);

    const { rows } = await runner.query(
      `UPDATE payment_provider_records
          SET status    = 'failed',
              failed_at = now()
              ${patchClause}
        WHERE id = $1
          AND status IN ('requires_action', 'pending', 'authorized')
        RETURNING ${COLUMNS}`,
      params,
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  /**
   * Flip an open row to `cancelled` with `metadata.failureReason
   * = "expired"`. This is structurally the same transition as
   * markCancelled — we use the cancelled status because Stripe's
   * `checkout.session.expired` is not a payment failure (no card
   * was even attempted), it's a session timeout. Patient can
   * renew via OrderPaymentService.renewPaymentSession.
   *
   * Kept as a distinct method (rather than re-using
   * markCancelled) so the calling service reads cleanly:
   *
   *   await paymentRecordRepo.markExpired(record.id, runner);
   *
   * vs an opaque markCancelled() call from a webhook handler.
   */
  async markExpired(
    id: string,
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord | null> {
    const { rows } = await runner.query(
      `UPDATE payment_provider_records
          SET status       = 'cancelled',
              cancelled_at = now(),
              metadata     = COALESCE(metadata, '{}'::jsonb)
                              || jsonb_build_object('failureReason', 'expired')
        WHERE id = $1
          AND status IN ('requires_action', 'pending', 'authorized')
        RETURNING ${COLUMNS}`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  /**
   * Look up the OPEN record for an order by (provider, providerRecordId).
   * Used by the webhook service: Stripe events carry the
   * checkout-session id, not our internal record id, so we need
   * this lookup to find the row to transition.
   *
   * Returns null when no open row matched — interpreted by the
   * service as "session already settled or never existed" which
   * is a 200-OK no-op (a duplicate webhook delivery would land here).
   */
  async findOpenByProviderRecordId(
    provider: PaymentProvider,
    providerRecordId: string,
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM payment_provider_records
        WHERE provider = $1
          AND provider_record_id = $2
          AND status IN ('requires_action', 'pending', 'authorized')
        LIMIT 1`,
      [provider, providerRecordId],
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  /**
   * Returns the succeeded payment record for an order, if any.
   * Used by refund/chargeback webhook handlers.
   */
  async findSucceededForOrder(
    orderId: string,
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM payment_provider_records
        WHERE order_id = $1
          AND status = 'succeeded'
        ORDER BY succeeded_at DESC NULLS LAST, created_at DESC
        LIMIT 1`,
      [orderId],
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  /**
   * Lookup by Stripe payment_intent id stored in metadata at succeed time.
   */
  async findByPaymentIntentId(
    paymentIntentId: string,
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM payment_provider_records
        WHERE provider = 'stripe'
          AND metadata->>'paymentIntentId' = $1
        ORDER BY created_at DESC
        LIMIT 1`,
      [paymentIntentId],
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  /**
   * Flip a succeeded row to `refunded`. Guarded — returns null when
   * already refunded or not succeeded. Safe for idempotent webhook replay.
   */
  async markRefunded(
    id: string,
    options: { refundId?: string | null; refundedAmount?: number | null } = {},
    runner: Querier = postgresService,
  ): Promise<PaymentProviderRecord | null> {
    const { rows } = await runner.query(
      `UPDATE payment_provider_records
          SET status = 'refunded',
              refunded_at = now(),
              refunded_amount = COALESCE($2, refunded_amount),
              metadata = CASE
                WHEN $3::text IS NOT NULL THEN
                  COALESCE(metadata, '{}'::jsonb)
                  || jsonb_build_object('refundId', $3::text)
                ELSE metadata
              END
        WHERE id = $1
          AND status = 'succeeded'
        RETURNING ${COLUMNS}`,
      [id, options.refundedAmount ?? null, options.refundId ?? null],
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
