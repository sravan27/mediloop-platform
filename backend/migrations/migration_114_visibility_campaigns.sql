-- Migration 114: Generic visibility campaigns / sponsored placements foundation
--
-- Platform-managed boosts for pharmacies, suppliers, and marketplace products.
-- Doctor aggressive paid ranking is out of scope (policy in docs only).

BEGIN;

CREATE TABLE IF NOT EXISTS visibility_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  owner_tenant_id UUID,
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  owner_type TEXT NOT NULL,
  campaign_type TEXT NOT NULL,
  target_entity_type TEXT NOT NULL,
  target_entity_id UUID,
  geography_json JSONB,
  categories TEXT[],
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  label TEXT NOT NULL DEFAULT 'featured',
  boost_weight NUMERIC(8, 4) NOT NULL DEFAULT 1.0,
  max_impressions INTEGER,
  max_clicks INTEGER,
  budget_cents INTEGER,
  currency TEXT NOT NULL DEFAULT 'EUR',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT visibility_campaigns_owner_type_check
    CHECK (owner_type IN ('pharmacy', 'supplier', 'platform')),
  CONSTRAINT visibility_campaigns_campaign_type_check
    CHECK (campaign_type IN (
      'featured_profile',
      'sponsored_product',
      'seasonal_campaign',
      'marketplace_featured_seller',
      'category_placement',
      'express_delivery_highlight',
      'service_highlight',
      'featured_supplier',
      'sponsored_supplier_product',
      'sponsored_marketplace_product',
      'featured_marketplace_product',
      'category_featured_product'
    )),
  CONSTRAINT visibility_campaigns_target_entity_type_check
    CHECK (target_entity_type IN (
      'pharmacy',
      'supplier',
      'marketplace_product',
      'public_product',
      'pharmacy_service',
      'supplier_product'
    )),
  CONSTRAINT visibility_campaigns_status_check
    CHECK (status IN ('draft', 'active', 'paused', 'expired', 'rejected')),
  CONSTRAINT visibility_campaigns_label_check
    CHECK (label IN ('sponsored', 'featured', 'promoted')),
  CONSTRAINT visibility_campaigns_boost_weight_positive
    CHECK (boost_weight > 0),
  CONSTRAINT visibility_campaigns_date_range_check
    CHECK (end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_visibility_campaigns_status_dates
  ON visibility_campaigns (status, start_at, end_at);

CREATE INDEX IF NOT EXISTS idx_visibility_campaigns_target
  ON visibility_campaigns (target_entity_type, target_entity_id)
  WHERE target_entity_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_visibility_campaigns_active_window
  ON visibility_campaigns (target_entity_type, campaign_type)
  WHERE status = 'active';

CREATE UNIQUE INDEX IF NOT EXISTS idx_visibility_campaigns_platform_template_key
  ON visibility_campaigns ((metadata->>'template_key'))
  WHERE owner_type = 'platform' AND (metadata->>'template_key') IS NOT NULL;

CREATE TABLE IF NOT EXISTS visibility_campaign_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES visibility_campaigns(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  session_id TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT visibility_campaign_events_event_type_check
    CHECK (event_type IN ('impression', 'click', 'conversion'))
);

CREATE INDEX IF NOT EXISTS idx_visibility_campaign_events_campaign
  ON visibility_campaign_events (campaign_id, occurred_at DESC);

COMMENT ON TABLE visibility_campaigns IS
  'Visibility boosts / sponsored placements — capped ranking overlay with mandatory disclosure labels.';
COMMENT ON TABLE visibility_campaign_events IS
  'Impression/click/conversion telemetry for visibility campaigns (foundation for future billing).';

COMMIT;
