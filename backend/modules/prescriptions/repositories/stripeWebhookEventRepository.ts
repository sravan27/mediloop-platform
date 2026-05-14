import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  StripeWebhookEventRow,
  StripeWebhookEventStatus,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `stripe_webhook_events` (migration_081 —
 * the at-most-once webhook processing ledger for PR 6b).
 *
 * Idempotency contract:
 *
 *   `event_id` is the PRIMARY KEY. `tryInsertReceived` performs
 *   `INSERT ... ON CONFLICT DO NOTHING` and returns whether the
 *   row was actually inserted. A `false` return means we have
 *   seen this event before — the route ACKs with 200 and the
 *   service does NO domain work. This is the database-enforced
 *   single line of defense; the rest of the service trusts it.
 *
 * Lifecycle:
 *
 *   tryInsertReceived  ->  markProcessed (success path)
 *                      ->  markFailed    (handler threw)
 *
 *   No state machine enforcement at the DB layer (the CHECK is
 *   on enum membership only). The service is the source of truth
 *   for legal transitions; if a "received" row gets stuck because
 *   the process crashed, an operator can re-issue
 *   markProcessed/markFailed manually.
 *
 * No role / audit / outbox concerns — repository is purely
 * infrastructural. PaymentWebhookService is where policy lives.
 */

const COLUMNS = `
  event_id,
  event_type,
  provider,
  status,
  raw_payload,
  attempt_count,
  last_error,
  received_at,
  processed_at,
  updated_at
`;

export class StripeWebhookEventRepository {
  /**
   * Attempt to insert a fresh "received" row for this Stripe
   * event. Returns:
   *   - `{ inserted: true, row }`  on first delivery (we own
   *                                 processing)
   *   - `{ inserted: false, row }` on duplicate delivery (existing
   *                                 row returned so the caller
   *                                 can decide how to ACK — e.g.
   *                                 "already processed" vs
   *                                 "stuck at received, retry?")
   *
   * Uses ON CONFLICT DO NOTHING so we get exactly one row in the
   * "DO NOTHING fired" branch and exactly one in the "INSERT
   * happened" branch. The follow-up SELECT is unconditional so
   * we always return the canonical row to the caller.
   */
  async tryInsertReceived(
    input: {
      eventId: string;
      eventType: string;
      rawPayload: Record<string, unknown>;
    },
    runner: Querier = postgresService,
  ): Promise<{ inserted: boolean; row: StripeWebhookEventRow }> {
    const insertResult = await runner.query(
      `INSERT INTO stripe_webhook_events (
         event_id,
         event_type,
         raw_payload,
         status
       )
       VALUES ($1, $2, $3::jsonb, 'received')
       ON CONFLICT (event_id) DO NOTHING
       RETURNING ${COLUMNS}`,
      [input.eventId, input.eventType, JSON.stringify(input.rawPayload)],
    );

    if (insertResult.rows.length > 0) {
      return {
        inserted: true,
        row: rowToWebhookEvent(insertResult.rows[0] as Record<string, unknown>),
      };
    }

    // Duplicate — fetch the existing row so the caller sees its
    // current status / attempt_count.
    const existing = await runner.query(
      `SELECT ${COLUMNS}
         FROM stripe_webhook_events
        WHERE event_id = $1
        LIMIT 1`,
      [input.eventId],
    );
    if (existing.rows.length === 0) {
      // Theoretically impossible: PK violation but row not present.
      // Treat as a transient anomaly the caller should retry.
      throw new Error(
        `stripe_webhook_events: row ${input.eventId} missing after ON CONFLICT (race?)`,
      );
    }
    return {
      inserted: false,
      row: rowToWebhookEvent(existing.rows[0] as Record<string, unknown>),
    };
  }

  /**
   * Mark an existing row as `processed`. Returns the updated row
   * or null if nothing matched (already processed / wrong id).
   *
   * Guarded WHERE status IN ('received','failed') so a manual
   * retry after a transient failure is supported and re-marking
   * an already-processed row is a no-op (callers usually don't
   * care about the return; tests do).
   */
  async markProcessed(
    eventId: string,
    runner: Querier = postgresService,
  ): Promise<StripeWebhookEventRow | null> {
    const { rows } = await runner.query(
      `UPDATE stripe_webhook_events
          SET status        = 'processed',
              processed_at  = now(),
              last_error    = NULL,
              attempt_count = attempt_count + 1
        WHERE event_id = $1
          AND status IN ('received', 'failed')
        RETURNING ${COLUMNS}`,
      [eventId],
    );
    if (rows.length === 0) return null;
    return rowToWebhookEvent(rows[0] as Record<string, unknown>);
  }

  /**
   * Mark an existing row as `failed` with a captured error
   * message. attempt_count is incremented every call so an
   * operator can see "tried 5 times".
   *
   * Truncates the error message to 1024 chars to keep the row
   * size sane.
   */
  async markFailed(
    eventId: string,
    error: string,
    runner: Querier = postgresService,
  ): Promise<StripeWebhookEventRow | null> {
    const safeError = error.length > 1024 ? error.slice(0, 1024) : error;
    const { rows } = await runner.query(
      `UPDATE stripe_webhook_events
          SET status        = 'failed',
              last_error    = $2,
              attempt_count = attempt_count + 1
        WHERE event_id = $1
          AND status IN ('received', 'failed')
        RETURNING ${COLUMNS}`,
      [eventId, safeError],
    );
    if (rows.length === 0) return null;
    return rowToWebhookEvent(rows[0] as Record<string, unknown>);
  }

  /**
   * Look up a webhook event row by id. Used by tests and by the
   * route's reconciliation endpoint (future).
   */
  async findById(
    eventId: string,
    runner: Querier = postgresService,
  ): Promise<StripeWebhookEventRow | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM stripe_webhook_events
        WHERE event_id = $1
        LIMIT 1`,
      [eventId],
    );
    if (rows.length === 0) return null;
    return rowToWebhookEvent(rows[0] as Record<string, unknown>);
  }
}

export const stripeWebhookEventRepository = new StripeWebhookEventRepository();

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

function rowToWebhookEvent(
  row: Record<string, unknown>,
): StripeWebhookEventRow {
  return {
    eventId: String(row.event_id),
    eventType: String(row.event_type),
    provider: String(row.provider) as "stripe",
    status: String(row.status) as StripeWebhookEventStatus,
    rawPayload: parseJson(row.raw_payload),
    attemptCount: Number(row.attempt_count ?? 0),
    lastError: row.last_error == null ? null : String(row.last_error),
    receivedAt: toIso(row.received_at) ?? "",
    processedAt: toIso(row.processed_at),
    updatedAt: toIso(row.updated_at) ?? "",
  };
}
