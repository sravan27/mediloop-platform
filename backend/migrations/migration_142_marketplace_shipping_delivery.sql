-- ===========================================================================
-- migration_142_marketplace_shipping_delivery.sql
-- PR-11 — Shipping address snapshot + shipment lifecycle.
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.order_shipping_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE
    REFERENCES marketplace.orders(id) ON DELETE CASCADE,
  customer_profile_id UUID NOT NULL
    REFERENCES marketplace.customer_profiles(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL,
  phone TEXT NULL,
  email TEXT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT NULL,
  postal_code TEXT NOT NULL,
  city TEXT NOT NULL,
  region TEXT NULL,
  country TEXT NOT NULL DEFAULT 'LU',
  delivery_instructions TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_order_shipping_addresses_profile
  ON marketplace.order_shipping_addresses (customer_profile_id);

COMMENT ON TABLE marketplace.order_shipping_addresses IS
  'PR-11 — Immutable-style shipping snapshot per marketplace order (buyer commerce only).';

CREATE TABLE IF NOT EXISTS marketplace.shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL
    REFERENCES marketplace.orders(id) ON DELETE CASCADE,
  seller_fulfilment_id UUID NOT NULL UNIQUE
    REFERENCES marketplace.seller_fulfilments(id) ON DELETE CASCADE,
  seller_tenant_id UUID NOT NULL
    REFERENCES public.tenants(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'ready_for_dispatch'
    CHECK (status IN (
      'pending',
      'ready_for_dispatch',
      'dispatched',
      'in_transit',
      'delivered',
      'failed',
      'cancelled'
    )),
  delivery_method TEXT NOT NULL DEFAULT 'carrier_delivery'
    CHECK (delivery_method IN ('pickup', 'local_delivery', 'carrier_delivery')),
  carrier_name TEXT NULL,
  tracking_number TEXT NULL,
  tracking_url TEXT NULL,
  ready_at TIMESTAMPTZ NULL,
  dispatched_at TIMESTAMPTZ NULL,
  delivered_at TIMESTAMPTZ NULL,
  failed_at TIMESTAMPTZ NULL,
  cancelled_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_marketplace_shipments_seller
  ON marketplace.shipments (seller_tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_shipments_order
  ON marketplace.shipments (order_id, created_at ASC);

COMMENT ON TABLE marketplace.shipments IS
  'PR-11 — One shipment per seller fulfilment; no delivery pricing in this table.';

COMMIT;
