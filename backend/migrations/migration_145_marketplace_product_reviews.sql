-- ===========================================================================
-- migration_145_marketplace_product_reviews.sql
-- PR-14 — Verified marketplace product reviews and helpful votes.
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS marketplace.product_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL
    REFERENCES marketplace.orders(id) ON DELETE CASCADE,
  order_item_id UUID NOT NULL
    REFERENCES marketplace.order_items(id) ON DELETE CASCADE,
  buyer_user_id UUID NOT NULL
    REFERENCES auth.users(id) ON DELETE RESTRICT,
  customer_profile_id UUID NOT NULL
    REFERENCES marketplace.customer_profiles(id) ON DELETE RESTRICT,
  listing_id UUID NOT NULL,
  seller_tenant_id UUID NOT NULL
    REFERENCES public.tenants(id) ON DELETE RESTRICT,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title TEXT NULL,
  body TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'published', 'rejected', 'hidden')),
  is_verified_purchase BOOLEAN NOT NULL DEFAULT true,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ NULL,
  rejected_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (order_item_id, customer_profile_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_product_reviews_listing_status
  ON marketplace.product_reviews (listing_id, status, published_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_marketplace_product_reviews_buyer
  ON marketplace.product_reviews (buyer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_product_reviews_order
  ON marketplace.product_reviews (order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS marketplace.review_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id UUID NOT NULL
    REFERENCES marketplace.product_reviews(id) ON DELETE CASCADE,
  user_id UUID NOT NULL
    REFERENCES auth.users(id) ON DELETE CASCADE,
  vote_type TEXT NOT NULL
    CHECK (vote_type IN ('helpful', 'not_helpful')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (review_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_review_votes_review
  ON marketplace.review_votes (review_id);

COMMENT ON TABLE marketplace.product_reviews IS
  'PR-14 — Verified purchase reviews per order item; default status pending for moderation.';
COMMENT ON TABLE marketplace.review_votes IS
  'PR-14 — Helpful / not helpful votes on published marketplace reviews.';

COMMIT;
