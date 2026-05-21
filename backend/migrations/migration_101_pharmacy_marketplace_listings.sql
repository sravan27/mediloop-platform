-- Migration 101: Pharmacy marketplace listings (sellable public products)
--
-- Publication overlay on pharmacy_stock_items (and linked medication_catalog rows).
-- Not a separate product universe — see docs/architecture/pharmacy-catalog-marketplace-architecture.md.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS pharmacy_marketplace_listings (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_tenant_id    UUID NOT NULL,
  stock_item_id         UUID NOT NULL REFERENCES pharmacy_stock_items(id) ON DELETE CASCADE,
  regulatory_type       TEXT NOT NULL,
  public_title          TEXT NOT NULL,
  public_subtitle       TEXT,
  public_description    TEXT,
  public_price          NUMERIC(12, 2),
  image_url             TEXT,
  category_label        TEXT,
  is_publicly_visible   BOOLEAN NOT NULL DEFAULT false,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (pharmacy_tenant_id, stock_item_id)
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_marketplace_listings_tenant
  ON pharmacy_marketplace_listings (pharmacy_tenant_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_marketplace_listings_visible
  ON pharmacy_marketplace_listings (pharmacy_tenant_id, is_publicly_visible)
  WHERE is_publicly_visible = true;
