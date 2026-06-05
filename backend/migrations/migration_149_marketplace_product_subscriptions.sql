-- ===========================================================================
-- migration_149_marketplace_product_subscriptions.sql
-- PR-19 — Marketplace product subscriptions / auto-replenishment foundations.
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.product_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_profile_id UUID NOT NULL
    REFERENCES marketplace.customer_profiles(id) ON DELETE CASCADE,
  buyer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'cancelled', 'failed')),
  frequency TEXT NOT NULL
    CHECK (frequency IN ('weekly', 'monthly', 'quarterly')),
  interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count > 0),
  next_run_at TIMESTAMPTZ NOT NULL,
  delivery_method TEXT NULL,
  shipping_address_snapshot JSONB NULL,
  payment_mode TEXT NOT NULL DEFAULT 'manual_checkout'
    CHECK (payment_mode IN ('manual_checkout')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paused_at TIMESTAMPTZ NULL,
  cancelled_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_marketplace_product_subscriptions_customer
  ON marketplace.product_subscriptions (customer_profile_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_product_subscriptions_buyer
  ON marketplace.product_subscriptions (buyer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_product_subscriptions_due
  ON marketplace.product_subscriptions (next_run_at)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS marketplace.product_subscription_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL
    REFERENCES marketplace.product_subscriptions(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  last_unit_price_amount INTEGER NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (subscription_id, listing_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_product_subscription_items_subscription
  ON marketplace.product_subscription_items (subscription_id);

CREATE TABLE IF NOT EXISTS marketplace.product_subscription_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL
    REFERENCES marketplace.product_subscriptions(id) ON DELETE CASCADE,
  status TEXT NOT NULL
    CHECK (status IN ('scheduled', 'cart_created', 'order_created', 'failed', 'skipped')),
  scheduled_for TIMESTAMPTZ NOT NULL,
  cart_id UUID NULL REFERENCES marketplace.carts(id) ON DELETE SET NULL,
  order_id UUID NULL REFERENCES marketplace.orders(id) ON DELETE SET NULL,
  warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ NULL,
  failed_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_marketplace_product_subscription_runs_subscription
  ON marketplace.product_subscription_runs (subscription_id, created_at DESC);

COMMENT ON TABLE marketplace.product_subscriptions IS
  'PR-19 — customer auto-replenishment subscriptions (manual checkout per cycle).';
COMMENT ON TABLE marketplace.product_subscription_items IS
  'PR-19 — line items attached to a marketplace product subscription.';
COMMENT ON TABLE marketplace.product_subscription_runs IS
  'PR-19 — per-cycle run audit (cart prep only; no auto-payment in v1).';

COMMIT;
