-- Migration 115: Boost product pricing catalog (Neon)
-- Links monetized boost SKUs to visibility_campaign templates.
-- Doctor pay-to-rank products are excluded by policy.

BEGIN;

CREATE TABLE IF NOT EXISTS boost_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  owner_type TEXT NOT NULL,
  target_entity_type TEXT NOT NULL,
  campaign_type TEXT NOT NULL,
  visibility_template_key TEXT NOT NULL,
  label TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  billing_period TEXT NOT NULL,
  duration_days INTEGER,
  max_impressions INTEGER,
  max_clicks INTEGER,
  boost_weight NUMERIC(8, 4) NOT NULL DEFAULT 1.1,
  is_active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT boost_products_key_unique UNIQUE (key),
  CONSTRAINT boost_products_owner_type_check
    CHECK (owner_type IN ('pharmacy', 'supplier', 'platform')),
  CONSTRAINT boost_products_target_entity_type_check
    CHECK (target_entity_type IN (
      'pharmacy',
      'supplier',
      'marketplace_product',
      'public_product',
      'pharmacy_service',
      'supplier_product'
    )),
  CONSTRAINT boost_products_label_check
    CHECK (label IN ('sponsored', 'featured', 'promoted')),
  CONSTRAINT boost_products_billing_period_check
    CHECK (billing_period IN ('day', 'week', 'month', 'campaign')),
  CONSTRAINT boost_products_price_positive CHECK (price_cents > 0),
  CONSTRAINT boost_products_boost_weight_cap
    CHECK (boost_weight > 0 AND boost_weight <= 1.15)
);

CREATE INDEX IF NOT EXISTS idx_boost_products_active_owner
  ON boost_products (is_active, owner_type, name);

CREATE INDEX IF NOT EXISTS idx_boost_products_target
  ON boost_products (target_entity_type, is_active);

COMMENT ON TABLE boost_products IS
  'Monetized visibility boost SKUs. Purchases map to visibility_campaign instances (activation in a later PR).';

COMMIT;
