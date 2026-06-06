-- ===========================================================================
-- migration_152_marketplace_subscription_off_session_billing_consent.sql
-- PR-23 — Off-session billing consent for marketplace subscriptions.
-- Records authorization only; no automatic charging in this release.
-- ===========================================================================

BEGIN;

ALTER TABLE marketplace.product_subscriptions
  DROP CONSTRAINT IF EXISTS product_subscriptions_payment_mode_check;

ALTER TABLE marketplace.product_subscriptions
  ADD CONSTRAINT product_subscriptions_payment_mode_check
  CHECK (payment_mode IN ('manual_checkout', 'automatic_billing_authorized'));

ALTER TABLE marketplace.product_subscriptions
  ADD COLUMN IF NOT EXISTS default_payment_method_id UUID NULL
    REFERENCES marketplace.customer_payment_methods(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS off_session_billing_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS off_session_billing_consented_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS off_session_billing_consent_version TEXT NULL,
  ADD COLUMN IF NOT EXISTS off_session_billing_consent_text TEXT NULL,
  ADD COLUMN IF NOT EXISTS off_session_billing_disabled_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_marketplace_product_subscriptions_default_pm
  ON marketplace.product_subscriptions (default_payment_method_id)
  WHERE default_payment_method_id IS NOT NULL;

COMMIT;
