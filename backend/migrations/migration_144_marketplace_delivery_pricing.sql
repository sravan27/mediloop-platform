-- ===========================================================================
-- migration_144_marketplace_delivery_pricing.sql
-- PR-13 — Delivery pricing rules, supplier capabilities, order fee snapshot.
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.delivery_pricing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country TEXT NOT NULL,
  region TEXT NULL,
  delivery_method TEXT NOT NULL
    CHECK (delivery_method IN ('pickup', 'local_delivery', 'carrier_delivery')),
  base_fee_amount INTEGER NOT NULL DEFAULT 0 CHECK (base_fee_amount >= 0),
  per_km_amount INTEGER NULL CHECK (per_km_amount IS NULL OR per_km_amount >= 0),
  free_delivery_threshold_amount INTEGER NULL
    CHECK (free_delivery_threshold_amount IS NULL OR free_delivery_threshold_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'EUR',
  is_active BOOLEAN NOT NULL DEFAULT true,
  priority INTEGER NOT NULL DEFAULT 0,
  valid_from TIMESTAMPTZ NULL,
  valid_until TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_delivery_pricing_rules_lookup
  ON marketplace.delivery_pricing_rules (country, delivery_method, is_active, priority DESC);

CREATE TABLE IF NOT EXISTS marketplace.supplier_delivery_capabilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_tenant_id UUID NOT NULL UNIQUE
    REFERENCES public.tenants(id) ON DELETE CASCADE,
  pickup_enabled BOOLEAN NOT NULL DEFAULT true,
  local_delivery_enabled BOOLEAN NOT NULL DEFAULT false,
  carrier_delivery_enabled BOOLEAN NOT NULL DEFAULT true,
  local_delivery_radius_km NUMERIC(8, 2) NULL
    CHECK (local_delivery_radius_km IS NULL OR local_delivery_radius_km >= 0),
  free_delivery_threshold_override_amount INTEGER NULL
    CHECK (free_delivery_threshold_override_amount IS NULL OR free_delivery_threshold_override_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_supplier_delivery_capabilities_tenant
  ON marketplace.supplier_delivery_capabilities (seller_tenant_id);

ALTER TABLE marketplace.orders
  ADD COLUMN IF NOT EXISTS delivery_method TEXT NULL
    CHECK (delivery_method IS NULL OR delivery_method IN (
      'pickup', 'local_delivery', 'carrier_delivery'
    )),
  ADD COLUMN IF NOT EXISTS delivery_fee_amount INTEGER NOT NULL DEFAULT 0
    CHECK (delivery_fee_amount >= 0),
  ADD COLUMN IF NOT EXISTS delivery_fee_currency TEXT NULL,
  ADD COLUMN IF NOT EXISTS delivery_pricing_rule_id UUID NULL
    REFERENCES marketplace.delivery_pricing_rules(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivery_quote_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON TABLE marketplace.delivery_pricing_rules IS
  'PR-13 — Platform-controlled delivery fee rules (Mediloop pricing engine).';
COMMENT ON TABLE marketplace.supplier_delivery_capabilities IS
  'PR-13 — Seller delivery method availability; sellers cannot set final fees.';

-- Default seed rules (superadmin UI deferred to later PR).
INSERT INTO marketplace.delivery_pricing_rules (
  country, region, delivery_method, base_fee_amount, currency, is_active, priority
)
SELECT v.country, NULL, v.delivery_method, v.base_fee_amount, 'EUR', true, v.priority
FROM (VALUES
  ('FR', 'pickup', 0, 100),
  ('FR', 'local_delivery', 490, 100),
  ('FR', 'carrier_delivery', 690, 100),
  ('LU', 'pickup', 0, 100),
  ('LU', 'local_delivery', 490, 100),
  ('LU', 'carrier_delivery', 690, 100)
) AS v(country, delivery_method, base_fee_amount, priority)
WHERE NOT EXISTS (
  SELECT 1 FROM marketplace.delivery_pricing_rules r
  WHERE r.country = v.country
    AND r.delivery_method = v.delivery_method
    AND r.region IS NULL
);

COMMIT;
