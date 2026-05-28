-- Migration 119: Supplier marketplace publishing (B2B catalog → public marketplace overlay)
--
-- Supplier B2B rows in b2b_supplier_products remain B2B-only.
-- Public marketplace visibility is explicit via supplier_marketplace_listings.

CREATE TABLE IF NOT EXISTS supplier_marketplace_entitlement_grants (
  supplier_tenant_id UUID PRIMARY KEY REFERENCES supplier_tenants(tenant_id) ON DELETE CASCADE,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  granted_by_user_id UUID,
  note TEXT
);

CREATE TABLE IF NOT EXISTS supplier_marketplace_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_tenant_id UUID NOT NULL REFERENCES supplier_tenants(tenant_id) ON DELETE CASCADE,
  supplier_catalog_item_id UUID NOT NULL REFERENCES b2b_supplier_products(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  public_price_cents INTEGER NOT NULL CHECK (public_price_cents > 0),
  currency TEXT NOT NULL DEFAULT 'EUR',
  images_json JSONB,
  category TEXT NOT NULL,
  subcategory TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  visibility TEXT NOT NULL DEFAULT 'hidden',
  compliance_status TEXT NOT NULL DEFAULT 'eligible',
  published_at TIMESTAMPTZ,
  unpublished_at TIMESTAMPTZ,
  created_by_user_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT supplier_marketplace_listings_unique_catalog
    UNIQUE (supplier_tenant_id, supplier_catalog_item_id),
  CONSTRAINT supplier_marketplace_listings_status_check
    CHECK (status IN ('draft', 'pending_review', 'published', 'unpublished', 'rejected')),
  CONSTRAINT supplier_marketplace_listings_visibility_check
    CHECK (visibility IN ('public', 'hidden')),
  CONSTRAINT supplier_marketplace_listings_compliance_status_check
    CHECK (compliance_status IN (
      'eligible',
      'blocked_rx',
      'blocked_secured',
      'blocked_controlled',
      'blocked_restricted',
      'blocked_missing_data',
      'manual_review_required'
    )),
  CONSTRAINT supplier_marketplace_listings_currency_check
    CHECK (currency = 'EUR')
);

CREATE INDEX IF NOT EXISTS idx_supplier_marketplace_listings_tenant_status
  ON supplier_marketplace_listings (supplier_tenant_id, status, visibility, compliance_status);

CREATE INDEX IF NOT EXISTS idx_supplier_marketplace_listings_published_public
  ON supplier_marketplace_listings (supplier_tenant_id, published_at DESC)
  WHERE status = 'published' AND visibility = 'public' AND compliance_status = 'eligible';
