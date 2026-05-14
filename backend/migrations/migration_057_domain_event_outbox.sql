-- Migration 057: Domain Event Outbox
--
-- Implements the transactional outbox pattern (spec 09_notifications_events_and_jobs).
-- A domain mutation INSERTs a row here *inside the same transaction* that updates
-- the aggregate. A background publisher (`OutboxPublisher`) later picks pending
-- rows up and dispatches them to notification / FHIR-sync / WebSocket / external
-- channels. This guarantees we never lose an event when the DB commits but a
-- downstream call fails.
--
-- `correlation_id` lets us tie related events together (e.g. a prescription_signed
-- event and its FHIR sync attempt) for tracing.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS domain_event_outbox (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type      TEXT NOT NULL,
  aggregate_type  TEXT NOT NULL,
  aggregate_id    UUID NOT NULL,
  tenant_id       UUID NULL,
  payload         JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  correlation_id  UUID NULL,
  status          TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'publishing', 'published', 'failed', 'dead_letter')),
  retry_count     INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error      TEXT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at    TIMESTAMPTZ NULL
);

-- Hot path: the publisher claims the next batch of rows due for delivery.
CREATE INDEX IF NOT EXISTS idx_outbox_pending_due
  ON domain_event_outbox (status, next_attempt_at)
  WHERE status IN ('pending', 'failed');

-- Lookup by aggregate (audit + debugging).
CREATE INDEX IF NOT EXISTS idx_outbox_aggregate
  ON domain_event_outbox (aggregate_type, aggregate_id, created_at DESC);

-- Lookup by correlation (tracing).
CREATE INDEX IF NOT EXISTS idx_outbox_correlation
  ON domain_event_outbox (correlation_id)
  WHERE correlation_id IS NOT NULL;
