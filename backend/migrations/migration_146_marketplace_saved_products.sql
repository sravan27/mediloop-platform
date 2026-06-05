-- ===========================================================================
-- migration_146_marketplace_saved_products.sql
-- PR-15 — Private saved product lists (wishlists) per marketplace customer.
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.saved_product_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_profile_id UUID NOT NULL
    REFERENCES marketplace.customer_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NULL,
  is_default BOOLEAN NOT NULL DEFAULT false,
  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility = 'private'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (customer_profile_id, name)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_saved_lists_one_default
  ON marketplace.saved_product_lists (customer_profile_id)
  WHERE is_default = true;

CREATE INDEX IF NOT EXISTS idx_marketplace_saved_lists_customer
  ON marketplace.saved_product_lists (customer_profile_id, created_at ASC);

CREATE TABLE IF NOT EXISTS marketplace.saved_product_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id UUID NOT NULL
    REFERENCES marketplace.saved_product_lists(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL,
  product_id UUID NULL,
  seller_tenant_id UUID NULL,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (list_id, listing_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_saved_items_list
  ON marketplace.saved_product_items (list_id, saved_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_saved_items_listing
  ON marketplace.saved_product_items (listing_id);

COMMENT ON TABLE marketplace.saved_product_lists IS
  'PR-15 — Private customer wishlists; one default Favorites list per profile.';
COMMENT ON TABLE marketplace.saved_product_items IS
  'PR-15 — Saved marketplace listing references with safe public snapshot metadata.';

COMMIT;
