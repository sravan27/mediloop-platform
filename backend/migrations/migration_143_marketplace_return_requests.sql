-- ===========================================================================
-- migration_143_marketplace_return_requests.sql
-- PR-12 — Return requests foundation (no Stripe refund execution).
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.return_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL
    REFERENCES marketplace.orders(id) ON DELETE CASCADE,
  buyer_user_id UUID NOT NULL
    REFERENCES auth.users(id) ON DELETE RESTRICT,
  customer_profile_id UUID NOT NULL
    REFERENCES marketplace.customer_profiles(id) ON DELETE RESTRICT,
  seller_tenant_id UUID NOT NULL
    REFERENCES public.tenants(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN (
      'requested',
      'approved',
      'rejected',
      'received',
      'refund_pending',
      'refund_completed',
      'cancelled'
    )),
  reason TEXT NOT NULL,
  customer_message TEXT NULL,
  seller_message TEXT NULL,
  admin_message TEXT NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at TIMESTAMPTZ NULL,
  rejected_at TIMESTAMPTZ NULL,
  received_at TIMESTAMPTZ NULL,
  refund_status TEXT NOT NULL DEFAULT 'not_applicable'
    CHECK (refund_status IN (
      'not_applicable',
      'pending',
      'approved',
      'completed',
      'failed'
    )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_return_requests_order
  ON marketplace.return_requests (order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_return_requests_buyer
  ON marketplace.return_requests (buyer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_return_requests_seller
  ON marketplace.return_requests (seller_tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS marketplace.return_request_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_request_id UUID NOT NULL
    REFERENCES marketplace.return_requests(id) ON DELETE CASCADE,
  order_item_id UUID NOT NULL
    REFERENCES marketplace.order_items(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  reason TEXT NOT NULL,
  condition_reported TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (return_request_id, order_item_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_return_request_items_order_item
  ON marketplace.return_request_items (order_item_id);

COMMENT ON TABLE marketplace.return_requests IS
  'PR-12 — Marketplace return requests; refund execution deferred to later PR.';
COMMENT ON TABLE marketplace.return_request_items IS
  'PR-12 — Line items included in a return request.';

COMMIT;
