-- ===========================================================================
-- migration_150_marketplace_advertising.sql
-- PR-21 — Marketplace supplier advertising (flat monthly campaigns, v1).
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.ad_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  campaign_type TEXT NOT NULL
    CHECK (campaign_type IN (
      'featured_product',
      'featured_category',
      'search_boost',
      'homepage_banner'
    )),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'paused', 'completed', 'expired')),
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  daily_budget_amount INTEGER NULL,
  total_budget_amount INTEGER NULL,
  bid_amount INTEGER NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ad_campaigns_date_range_check CHECK (end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_ad_campaigns_seller
  ON marketplace.ad_campaigns (seller_tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_ad_campaigns_active_window
  ON marketplace.ad_campaigns (status, start_at, end_at)
  WHERE status IN ('active', 'paused');

CREATE TABLE IF NOT EXISTS marketplace.ad_campaign_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL
    REFERENCES marketplace.ad_campaigns(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, listing_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_ad_campaign_products_listing
  ON marketplace.ad_campaign_products (listing_id);

CREATE TABLE IF NOT EXISTS marketplace.ad_impressions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL
    REFERENCES marketplace.ad_campaigns(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL,
  customer_profile_id UUID NULL
    REFERENCES marketplace.customer_profiles(id) ON DELETE SET NULL,
  placement TEXT NOT NULL
    CHECK (placement IN (
      'homepage',
      'category',
      'search',
      'product_recommendation_slot'
    )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_ad_impressions_campaign
  ON marketplace.ad_impressions (campaign_id, created_at DESC);

CREATE TABLE IF NOT EXISTS marketplace.ad_clicks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL
    REFERENCES marketplace.ad_campaigns(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL,
  customer_profile_id UUID NULL
    REFERENCES marketplace.customer_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_ad_clicks_campaign
  ON marketplace.ad_clicks (campaign_id, created_at DESC);

COMMENT ON TABLE marketplace.ad_campaigns IS
  'PR-21 — supplier-funded marketplace ad campaigns (flat monthly v1; no RTB).';
COMMENT ON TABLE marketplace.ad_campaign_products IS
  'PR-21 — listings promoted by an ad campaign.';
COMMENT ON TABLE marketplace.ad_impressions IS
  'PR-21 — marketplace promotional placement impressions (no clinical surfaces).';
COMMENT ON TABLE marketplace.ad_clicks IS
  'PR-21 — marketplace promotional placement clicks.';

COMMIT;
