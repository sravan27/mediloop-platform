-- ===========================================================================
-- migration_141_marketplace_seller_fulfilments.sql
-- PR-10 — Seller fulfilment groups for paid marketplace orders.
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.seller_fulfilments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL
    REFERENCES marketplace.orders(id) ON DELETE CASCADE,
  seller_tenant_id UUID NOT NULL
    REFERENCES public.tenants(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'accepted',
      'preparing',
      'ready_for_pickup',
      'cancelled'
    )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ NULL,
  prepared_at TIMESTAMPTZ NULL,
  ready_at TIMESTAMPTZ NULL,
  cancelled_at TIMESTAMPTZ NULL,
  UNIQUE (order_id, seller_tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_seller_fulfilments_seller
  ON marketplace.seller_fulfilments (seller_tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_seller_fulfilments_order
  ON marketplace.seller_fulfilments (order_id);

CREATE TABLE IF NOT EXISTS marketplace.seller_fulfilment_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_fulfilment_id UUID NOT NULL
    REFERENCES marketplace.seller_fulfilments(id) ON DELETE CASCADE,
  order_item_id UUID NOT NULL
    REFERENCES marketplace.order_items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'accepted',
      'preparing',
      'ready_for_pickup',
      'cancelled'
    )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (seller_fulfilment_id, order_item_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_seller_fulfilment_items_fulfilment
  ON marketplace.seller_fulfilment_items (seller_fulfilment_id);

COMMENT ON TABLE marketplace.seller_fulfilments IS
  'PR-10 — One fulfilment group per seller tenant per paid marketplace order.';
COMMENT ON TABLE marketplace.seller_fulfilment_items IS
  'PR-10 — Line items included in a seller fulfilment group.';

COMMIT;
