import type {
  DomainAggregateType,
  DomainEventType,
} from "../../prescriptions/types/statuses.ts";

export type OutboxStatus =
  | "pending"
  | "publishing"
  | "published"
  | "failed"
  | "dead_letter";

/**
 * Shape an event takes when it's first inserted into the outbox.
 *
 * - `payload` is the durable, structured business data (JSON-serializable).
 * - `metadata` is small operational context (request id, actor user id, etc.)
 *   that shouldn't bloat the payload but is useful for tracing.
 * - `correlationId` ties together a chain of events triggered by the same
 *   originating command. Optional.
 */
export interface AppendDomainEventInput {
  eventType: DomainEventType;
  aggregateType: DomainAggregateType;
  aggregateId: string;
  tenantId?: string | null;
  payload?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  correlationId?: string | null;
}

/**
 * Row read from `domain_event_outbox`. Mirrors the column order/types of
 * migration_057_domain_event_outbox.sql exactly.
 */
export interface OutboxRecord {
  id: string;
  eventType: DomainEventType;
  aggregateType: DomainAggregateType;
  aggregateId: string;
  tenantId: string | null;
  payload: Record<string, unknown>;
  metadata: Record<string, unknown>;
  correlationId: string | null;
  status: OutboxStatus;
  retryCount: number;
  nextAttemptAt: string;
  lastError: string | null;
  createdAt: string;
  publishedAt: string | null;
}

/**
 * Contract a downstream transport must implement to be wired into the
 * `OutboxPublisher`. Examples (future PRs): WebSocketDispatcher, FhirSyncWorker,
 * EmailNotifier, SmsNotifier.
 *
 * Implementations should:
 *   - Be idempotent on `record.id` whenever possible (events can replay).
 *   - Throw on transient failure so the publisher retries.
 *   - Resolve normally on success.
 */
export interface OutboxEventHandler {
  readonly name: string;
  /**
   * Return `true` if this handler is interested in the event. Allows multiple
   * handlers to be registered without a central event-type routing table.
   */
  supports(record: OutboxRecord): boolean;
  handle(record: OutboxRecord): Promise<void>;
}
