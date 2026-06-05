-- ===========================================================================
-- migration_151_marketplace_customer_payment_methods.sql
-- PR-22 — Marketplace saved payment methods (Stripe references only).
-- ===========================================================================

BEGIN;

ALTER TABLE marketplace.customer_profiles
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_customer_profiles_stripe_customer
  ON marketplace.customer_profiles (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS marketplace.customer_payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_profile_id UUID NOT NULL
    REFERENCES marketplace.customer_profiles(id) ON DELETE CASCADE,
  buyer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payment_provider TEXT NOT NULL DEFAULT 'stripe',
  stripe_customer_id TEXT NOT NULL,
  stripe_payment_method_id TEXT NOT NULL,
  brand TEXT NULL,
  last4 TEXT NULL,
  exp_month SMALLINT NULL,
  exp_year SMALLINT NULL,
  is_default BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'removed', 'expired', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_at TIMESTAMPTZ NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT marketplace_customer_payment_methods_provider_pm_key
    UNIQUE (payment_provider, stripe_payment_method_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_customer_payment_methods_profile
  ON marketplace.customer_payment_methods (customer_profile_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_customer_payment_methods_one_default
  ON marketplace.customer_payment_methods (customer_profile_id)
  WHERE is_default = true AND status = 'active';

COMMENT ON COLUMN marketplace.customer_profiles.stripe_customer_id IS
  'PR-22 — Stripe Customer id for marketplace buyer (separate from patient Stripe context).';
COMMENT ON TABLE marketplace.customer_payment_methods IS
  'PR-22 — Safe card display metadata + Stripe PaymentMethod references. Never store PAN/CVV.';

COMMIT;
