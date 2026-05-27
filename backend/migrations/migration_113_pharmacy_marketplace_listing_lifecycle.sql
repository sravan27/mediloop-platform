-- Migration 113: Pharmacy marketplace listing lifecycle + compliance columns
--
-- Extends pharmacy_marketplace_listings (migration_101) with publication state.
-- is_publicly_visible remains synced by application code for backward compatibility.

ALTER TABLE pharmacy_marketplace_listings
  ADD COLUMN IF NOT EXISTS medication_catalog_id UUID REFERENCES medication_catalog(id),
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'hidden',
  ADD COLUMN IF NOT EXISTS compliance_status TEXT NOT NULL DEFAULT 'eligible',
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS unpublished_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_by_user_id UUID,
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'EUR';

ALTER TABLE pharmacy_marketplace_listings
  DROP CONSTRAINT IF EXISTS pharmacy_marketplace_listings_status_check;

ALTER TABLE pharmacy_marketplace_listings
  ADD CONSTRAINT pharmacy_marketplace_listings_status_check
  CHECK (status IN ('draft', 'pending_review', 'published', 'unpublished', 'rejected'));

ALTER TABLE pharmacy_marketplace_listings
  DROP CONSTRAINT IF EXISTS pharmacy_marketplace_listings_visibility_check;

ALTER TABLE pharmacy_marketplace_listings
  ADD CONSTRAINT pharmacy_marketplace_listings_visibility_check
  CHECK (visibility IN ('public', 'hidden'));

ALTER TABLE pharmacy_marketplace_listings
  DROP CONSTRAINT IF EXISTS pharmacy_marketplace_listings_compliance_status_check;

ALTER TABLE pharmacy_marketplace_listings
  ADD CONSTRAINT pharmacy_marketplace_listings_compliance_status_check
  CHECK (compliance_status IN (
    'eligible',
    'blocked_rx',
    'blocked_secured',
    'blocked_controlled',
    'blocked_missing_data',
    'manual_review_required'
  ));

-- Backfill lifecycle from legacy visibility flag
UPDATE pharmacy_marketplace_listings l
SET
  status = CASE WHEN l.is_publicly_visible THEN 'published' ELSE 'draft' END,
  visibility = CASE WHEN l.is_publicly_visible THEN 'public' ELSE 'hidden' END,
  published_at = CASE WHEN l.is_publicly_visible THEN COALESCE(l.published_at, l.updated_at) ELSE NULL END,
  medication_catalog_id = COALESCE(
    l.medication_catalog_id,
    (SELECT si.medication_catalog_id FROM pharmacy_stock_items si WHERE si.id = l.stock_item_id)
  )
WHERE l.status = 'draft' OR l.published_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pharmacy_marketplace_listings_published_public
  ON pharmacy_marketplace_listings (pharmacy_tenant_id, status, visibility, compliance_status)
  WHERE status = 'published' AND visibility = 'public' AND compliance_status = 'eligible';
