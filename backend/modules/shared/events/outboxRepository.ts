import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  AppendDomainEventInput,
  OutboxRecord,
  OutboxStatus,
} from "./outbox.types.ts";

/**
 * Convenience: the subset of `postgresService` / `QueryRunner` that the
 * outbox repository actually uses. Lets callers pass either a transactional
 * runner OR the default service without an adapter layer.
 */
type Querier = Pick<QueryRunner, "query">;

/**
 * Repository for `domain_event_outbox`.
 *
 * Design:
 *  - `appendEvent` is the only write path callers should use to enqueue an
 *    event. It must be invoked from within the same logical unit of work as
 *    the business-state mutation (e.g. inside the same DB transaction or
 *    immediately after the COMMIT of a single-statement mutation) so we never
 *    lose events.
 *  - `claimBatch` uses `SELECT ... FOR UPDATE SKIP LOCKED` so multiple
 *    publisher instances can safely run in parallel without double-processing.
 *  - Retry backoff is exponential: 30s × 2^retryCount, capped at 1h.
 *
 * NB: this repository is intentionally side-effect-light. The publisher worker
 * (see `outboxPublisher.ts`) is responsible for actually dispatching events.
 */
export class OutboxRepository {
  static readonly RETRY_BASE_SECONDS = 30;
  static readonly RETRY_CAP_SECONDS = 3600;
  static readonly DEAD_LETTER_AFTER_RETRIES = 12;

  /**
   * Append a new event row. Accepts an optional `runner` so the caller can
   * inline the INSERT into a larger transaction (e.g. the prescription
   * service wraps prescription + outbox + audit in one `withTransaction`).
   * When `runner` is omitted, falls back to `postgresService` for backward
   * compatibility.
   */
  async appendEvent(
    input: AppendDomainEventInput,
    runner: Querier = postgresService,
  ): Promise<OutboxRecord> {
    const { rows } = await runner.query(
      `INSERT INTO domain_event_outbox (
         event_type,
         aggregate_type,
         aggregate_id,
         tenant_id,
         payload,
         metadata,
         correlation_id
       )
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)
       RETURNING ${OUTBOX_COLUMNS}`,
      [
        input.eventType,
        input.aggregateType,
        input.aggregateId,
        input.tenantId ?? null,
        JSON.stringify(input.payload ?? {}),
        JSON.stringify(input.metadata ?? {}),
        input.correlationId ?? null,
      ],
    );

    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  /**
   * Atomically claim up to `limit` rows that are due for delivery and flip
   * their status to `publishing` so no other worker picks them up.
   *
   * Uses `FOR UPDATE SKIP LOCKED` for multi-publisher safety.
   */
  async claimBatch(limit = 20): Promise<OutboxRecord[]> {
    const { rows } = await postgresService.query(
      `WITH due AS (
         SELECT id
           FROM domain_event_outbox
          WHERE status IN ('pending', 'failed')
            AND next_attempt_at <= now()
          ORDER BY next_attempt_at ASC
          LIMIT $1
          FOR UPDATE SKIP LOCKED
       )
       UPDATE domain_event_outbox o
          SET status = 'publishing'
         FROM due
        WHERE o.id = due.id
       RETURNING ${OUTBOX_COLUMNS_PREFIXED}`,
      [limit],
    );

    return (rows as Record<string, unknown>[]).map(rowToRecord);
  }

  async markPublished(id: string): Promise<void> {
    await postgresService.query(
      `UPDATE domain_event_outbox
          SET status = 'published',
              published_at = now(),
              last_error = NULL
        WHERE id = $1`,
      [id],
    );
  }

  async markFailed(id: string, errorMessage: string): Promise<void> {
    await postgresService.query(
      `UPDATE domain_event_outbox
          SET retry_count = retry_count + 1,
              last_error = $2,
              status = CASE
                WHEN retry_count + 1 >= $3 THEN 'dead_letter'
                ELSE 'failed'
              END,
              next_attempt_at = now() + (
                LEAST($4, $5 * power(2, retry_count + 1)) * interval '1 second'
              )
        WHERE id = $1`,
      [
        id,
        errorMessage.slice(0, 4000),
        OutboxRepository.DEAD_LETTER_AFTER_RETRIES,
        OutboxRepository.RETRY_CAP_SECONDS,
        OutboxRepository.RETRY_BASE_SECONDS,
      ],
    );
  }

  /**
   * Used by the publisher's shutdown hook to release events that were claimed
   * but never processed (e.g. process killed mid-batch). They go back to
   * `pending` so another worker can retry them immediately.
   */
  async releaseClaimed(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await postgresService.query(
      `UPDATE domain_event_outbox
          SET status = 'pending'
        WHERE id = ANY($1::uuid[])
          AND status = 'publishing'`,
      [ids],
    );
  }

  async findById(id: string): Promise<OutboxRecord | null> {
    const { rows } = await postgresService.query(
      `SELECT ${OUTBOX_COLUMNS}
         FROM domain_event_outbox
        WHERE id = $1
        LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  async countByStatus(status: OutboxStatus): Promise<number> {
    const { rows } = await postgresService.query(
      `SELECT count(*)::int AS c FROM domain_event_outbox WHERE status = $1`,
      [status],
    );
    return Number((rows[0] as { c: number }).c);
  }
}

const OUTBOX_COLUMNS = `
  id::text                 AS id,
  event_type               AS event_type,
  aggregate_type           AS aggregate_type,
  aggregate_id::text       AS aggregate_id,
  tenant_id::text          AS tenant_id,
  payload                  AS payload,
  metadata                 AS metadata,
  correlation_id::text     AS correlation_id,
  status                   AS status,
  retry_count              AS retry_count,
  next_attempt_at          AS next_attempt_at,
  last_error               AS last_error,
  created_at               AS created_at,
  published_at             AS published_at
`;

// Same columns but with the `o.` alias prefix for use inside UPDATE...RETURNING.
const OUTBOX_COLUMNS_PREFIXED = OUTBOX_COLUMNS.replace(/(^|\n)\s+/g, "$1  o.");

function rowToRecord(row: Record<string, unknown>): OutboxRecord {
  return {
    id: String(row.id),
    eventType: row.event_type as OutboxRecord["eventType"],
    aggregateType: row.aggregate_type as OutboxRecord["aggregateType"],
    aggregateId: String(row.aggregate_id),
    tenantId: row.tenant_id == null ? null : String(row.tenant_id),
    payload: (row.payload as Record<string, unknown>) ?? {},
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    correlationId: row.correlation_id == null ? null : String(row.correlation_id),
    status: row.status as OutboxStatus,
    retryCount: Number(row.retry_count),
    nextAttemptAt: toIsoString(row.next_attempt_at),
    lastError: row.last_error == null ? null : String(row.last_error),
    createdAt: toIsoString(row.created_at),
    publishedAt: row.published_at == null ? null : toIsoString(row.published_at),
  };
}

function toIsoString(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export const outboxRepository = new OutboxRepository();
