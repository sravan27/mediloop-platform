-- ===========================================================================
-- migration_138_marketplace_carts.sql
-- PR-5 — Server-side marketplace carts + cart items (customer_profile ownership).
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_profile_id UUID NOT NULL
    REFERENCES marketplace.customer_profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'converted', 'abandoned', 'expired')),
  currency TEXT NOT NULL DEFAULT 'EUR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_carts_one_active_per_customer
  ON marketplace.carts (customer_profile_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_marketplace_carts_customer_updated
  ON marketplace.carts (customer_profile_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS marketplace.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id UUID NOT NULL REFERENCES marketplace.carts(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL,
  product_id UUID NULL,
  seller_tenant_id UUID NULL REFERENCES public.tenants(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_amount INTEGER NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cart_id, listing_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_cart_items_cart_id
  ON marketplace.cart_items (cart_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_cart_items_listing_id
  ON marketplace.cart_items (listing_id);

COMMENT ON TABLE marketplace.carts IS
  'PR-5 — one active server cart per marketplace.customer_profiles row.';
COMMENT ON TABLE marketplace.cart_items IS
  'PR-5 — line items keyed by public listing_id; prices from server listing snapshot.';

COMMIT;
