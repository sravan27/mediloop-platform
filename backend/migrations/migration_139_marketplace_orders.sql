-- ===========================================================================
-- migration_139_marketplace_orders.sql
-- PR-7 — Marketplace checkout orders + order line items (customer ownership).
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_profile_id UUID NOT NULL
    REFERENCES marketplace.customer_profiles(id) ON DELETE RESTRICT,
  buyer_user_id UUID NOT NULL
    REFERENCES auth.users(id) ON DELETE RESTRICT,
  source_cart_id UUID NULL
    REFERENCES marketplace.carts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'awaiting_payment'
    CHECK (status IN ('draft', 'awaiting_payment', 'paid', 'cancelled', 'failed')),
  currency TEXT NOT NULL DEFAULT 'EUR',
  subtotal_amount INTEGER NOT NULL CHECK (subtotal_amount >= 0),
  total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
  payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'processing', 'paid', 'failed', 'refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_orders_customer_profile
  ON marketplace.orders (customer_profile_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_orders_buyer_user
  ON marketplace.orders (buyer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_orders_source_cart
  ON marketplace.orders (source_cart_id)
  WHERE source_cart_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS marketplace.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL
    REFERENCES marketplace.orders(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL,
  seller_tenant_id UUID NOT NULL
    REFERENCES public.tenants(id) ON DELETE RESTRICT,
  product_id UUID NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_amount INTEGER NOT NULL CHECK (unit_price_amount >= 0),
  line_total_amount INTEGER NOT NULL CHECK (line_total_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'EUR',
  public_availability_snapshot TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_order_items_order_id
  ON marketplace.order_items (order_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_marketplace_order_items_listing_id
  ON marketplace.order_items (listing_id);

CREATE INDEX IF NOT EXISTS idx_marketplace_order_items_seller_tenant
  ON marketplace.order_items (seller_tenant_id);

COMMENT ON TABLE marketplace.orders IS
  'PR-7 — marketplace checkout orders owned by marketplace.customer_profiles.';
COMMENT ON TABLE marketplace.order_items IS
  'PR-7 — immutable line snapshot at checkout; seller_tenant_id for fulfillment routing.';

COMMIT;
