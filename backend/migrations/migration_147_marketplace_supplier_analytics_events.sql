-- migration_147_marketplace_supplier_analytics_events.sql
-- PR-17 — Supplier marketplace analytics event store (aggregated reads only).

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.supplier_analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  listing_id UUID NULL,
  product_id UUID NULL,
  event_type TEXT NOT NULL,
  customer_profile_id UUID NULL REFERENCES marketplace.customer_profiles(id) ON DELETE SET NULL,
  order_id UUID NULL REFERENCES marketplace.orders(id) ON DELETE SET NULL,
  order_item_id UUID NULL,
  amount INTEGER NULL,
  currency TEXT NULL DEFAULT 'EUR',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT supplier_analytics_events_event_type_check CHECK (
    event_type IN (
      'listing_viewed',
      'product_saved',
      'added_to_cart',
      'checkout_started',
      'order_paid',
      'review_submitted',
      'return_requested',
      'stock_out',
      'low_stock'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_supplier_analytics_events_seller_created
  ON marketplace.supplier_analytics_events (seller_tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_supplier_analytics_events_seller_type_created
  ON marketplace.supplier_analytics_events (seller_tenant_id, event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_supplier_analytics_events_listing_created
  ON marketplace.supplier_analytics_events (listing_id, created_at DESC)
  WHERE listing_id IS NOT NULL;

COMMENT ON TABLE marketplace.supplier_analytics_events IS
  'PR-17 — append-only supplier marketplace funnel events. No PII in API responses.';

COMMIT;
