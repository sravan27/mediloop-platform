-- Operational pharmacy medication databank search (post-BDPM bulk load).
-- Supports ILIKE '%term%' on normalized_display_name, brand_name, generic_name, code.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_medication_catalog_import_batch
  ON medication_catalog (import_batch_id)
  WHERE import_batch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_medication_catalog_active_ndn
  ON medication_catalog (normalized_display_name)
  WHERE is_active = true AND normalized_display_name IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_medication_catalog_ndn_trgm
  ON medication_catalog USING gin (normalized_display_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_medication_catalog_brand_trgm
  ON medication_catalog USING gin (brand_name gin_trgm_ops)
  WHERE brand_name IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_medication_catalog_generic_trgm
  ON medication_catalog USING gin (generic_name gin_trgm_ops)
  WHERE generic_name IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_medication_catalog_code_trgm
  ON medication_catalog USING gin (code gin_trgm_ops);

COMMENT ON INDEX idx_medication_catalog_ndn_trgm IS
  'Pharmacy databank ILIKE search on normalized_display_name (pg_trgm).';

COMMIT;
