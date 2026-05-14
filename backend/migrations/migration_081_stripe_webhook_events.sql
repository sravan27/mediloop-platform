-- ===========================================================================
-- migration_081_stripe_webhook_events.sql
--
-- Phase 2 PR 6b — Stripe payment webhook ledger.
--
-- Stripe webhook delivery is at-least-once: a transient 5xx, a slow
-- response, or even a routine retry policy can cause the same event
-- (same `event_id`) to be delivered multiple times. To make our
-- handler safely re-entrant we record every received event in this
-- ledger BEFORE doing any domain work, then update its status when
-- the work completes or fails.
--
-- The ledger gives us three guarantees:
--
--   1. STRONG IDEMPOTENCY. `event_id` is the primary key. A
--      re-delivery hits a 23505 on insert -> handler returns 200 OK
--      with `duplicate=true`, no domain side effects.
--
--   2. CRASH SAFETY. If the process dies between "received" and
--      "processed", we can find the abandoned row at boot (status =
--      'received' with old received_at) and replay or alert. The
--      attempt_count column lets us cap retries to avoid a poison
--      event spinning forever.
--
--   3. AUDIT / RECONCILIATION. `raw_payload` keeps the verified
--      event body for forensic review (e.g. "did Stripe really send
--      us a checkout.session.expired for order X on date Y?"). Stored
--      as JSONB so we can index on `event_type` and `payload->>'id'`
--      without rebuilding the table.
--
-- All changes are additive / idempotent. Re-runs are no-ops.
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS stripe_webhook_events (
  -- Stripe's `evt_xxx` event id. PRIMARY KEY enforces "exactly once
  -- processed" at the database layer regardless of application
  -- bugs / racey concurrent webhook deliveries.
  event_id           TEXT PRIMARY KEY,

  -- Mirror of `event.type` so we can index / filter without
  -- decoding the raw payload.
  event_type         TEXT NOT NULL,

  -- Provider literal — kept for future multi-provider support; this
  -- PR only ever inserts 'stripe' here.
  provider           TEXT NOT NULL DEFAULT 'stripe'
                       CHECK (provider IN ('stripe')),

  -- Lifecycle:
  --   received  -> row created, work not yet started
  --   processed -> domain handler returned successfully
  --   failed    -> domain handler threw; last_error is set
  --
  -- We deliberately do NOT add a "duplicate" state: dup deliveries
  -- never reach insert because the PK rejects them.
  status             TEXT NOT NULL DEFAULT 'received'
                       CHECK (status IN ('received', 'processed', 'failed')),

  -- The full verified event body. Lets us replay or audit without
  -- another Stripe API call. Verified == signature already checked
  -- by `Stripe.webhooks.constructEvent` upstream of the insert.
  raw_payload        JSONB NOT NULL,

  -- Number of times the domain handler has attempted this event.
  -- Incremented by the service on each retry. PR B does not retry
  -- automatically; this column is the API surface a future retry
  -- worker / dead-letter alarm will lean on.
  attempt_count      INTEGER NOT NULL DEFAULT 0,

  last_error         TEXT NULL,

  received_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at       TIMESTAMPTZ NULL,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE stripe_webhook_events IS
  'At-most-once processing ledger for Stripe webhook deliveries. '
  'PRIMARY KEY (event_id) guarantees idempotency; status drives the '
  '"received -> processed | failed" lifecycle. PR 6b.';

COMMENT ON COLUMN stripe_webhook_events.event_id IS
  'Stripe `evt_xxx` id. PRIMARY KEY enforces idempotency at the DB '
  'layer; a 23505 on insert means duplicate delivery -> ack with 200.';

COMMENT ON COLUMN stripe_webhook_events.status IS
  'Lifecycle: received (row created) -> processed (success) | failed '
  '(error captured in last_error). No "duplicate" state because dup '
  'deliveries never insert.';

COMMENT ON COLUMN stripe_webhook_events.raw_payload IS
  'Full verified event body. JSONB so we can index event_type and '
  'object ids without a separate column for each.';

-- Common reconciliation queries we expect:
--   - "show me failed events in the last hour"
--   - "show me events still 'received' older than 5 min"
--   - "show me everything that touched order X"
CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_status_received_at
  ON stripe_webhook_events (status, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_type
  ON stripe_webhook_events (event_type, received_at DESC);

-- Generated index on the order id that Stripe stamped in metadata
-- when the session was created (see OrderPaymentService.lockForPayment).
-- Lets us find "all webhook activity for order X" without a full table
-- scan over JSONB.
CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_order_id
  ON stripe_webhook_events ((raw_payload -> 'data' -> 'object' -> 'metadata' ->> 'order_id'))
  WHERE raw_payload -> 'data' -> 'object' -> 'metadata' ->> 'order_id' IS NOT NULL;

-- Keep updated_at fresh on every status / attempt change.
CREATE OR REPLACE FUNCTION trg_stripe_webhook_events_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_stripe_webhook_events_updated_at'
  ) THEN
    CREATE TRIGGER trg_stripe_webhook_events_updated_at
      BEFORE UPDATE ON stripe_webhook_events
      FOR EACH ROW EXECUTE FUNCTION trg_stripe_webhook_events_set_updated_at();
  END IF;
END $$;

COMMIT;
