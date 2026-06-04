-- ===========================================================================
-- migration_140_marketplace_order_payment.sql
-- PR-8 — Stripe Checkout payment fields on marketplace.orders.
-- ===========================================================================

BEGIN;

ALTER TABLE marketplace.orders
  ADD COLUMN IF NOT EXISTS payment_provider TEXT NULL,
  ADD COLUMN IF NOT EXISTS payment_reference TEXT NULL,
  ADD COLUMN IF NOT EXISTS stripe_checkout_session_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS stripe_payment_intent_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS payment_requested_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS payment_expires_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS payment_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_marketplace_orders_stripe_checkout_session
  ON marketplace.orders (stripe_checkout_session_id)
  WHERE stripe_checkout_session_id IS NOT NULL;

COMMENT ON COLUMN marketplace.orders.payment_provider IS
  'PR-8 — e.g. stripe; set when a checkout session is created.';
COMMENT ON COLUMN marketplace.orders.stripe_checkout_session_id IS
  'PR-8 — active or last Stripe Checkout session for idempotent payment requests.';

COMMIT;
