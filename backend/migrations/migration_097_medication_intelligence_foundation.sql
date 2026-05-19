-- Migration 097: Medication intelligence foundation (import provenance + catalog extensions)
--
-- Extends medication_catalog for multi-source national data without breaking
-- (code, code_system) uniqueness used by prescription_items and pharmacy_stock.

-- ---------------------------------------------------------------------------
-- medication_import_batches
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS medication_import_batches (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_system   TEXT NOT NULL
                    CHECK (source_system IN ('BDPM', 'EMA', 'CNS_LU', 'VIDAL', 'INTERNAL')),
  source_version  TEXT NOT NULL,
  dry_run         BOOLEAN NOT NULL DEFAULT false,
  status          TEXT NOT NULL DEFAULT 'running'
                    CHECK (status IN ('running', 'completed', 'failed', 'cancelled')),
  stats           JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_summary   TEXT NULL,
  started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ NULL,
  created_by      TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_medication_import_batches_source
  ON medication_import_batches (source_system, started_at DESC);

-- ---------------------------------------------------------------------------
-- medication_source_records — per imported row audit + idempotency
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS medication_source_records (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  import_batch_id     UUID NOT NULL REFERENCES medication_import_batches(id) ON DELETE CASCADE,
  source_system       TEXT NOT NULL
                        CHECK (source_system IN ('BDPM', 'EMA', 'CNS_LU', 'VIDAL', 'INTERNAL')),
  source_identifier   TEXT NOT NULL,
  content_hash        TEXT NOT NULL,
  normalized_record   JSONB NOT NULL,
  apply_status        TEXT NOT NULL DEFAULT 'pending'
                        CHECK (apply_status IN (
                          'pending', 'applied', 'skipped', 'conflict', 'error'
                        )),
  medication_catalog_id UUID NULL REFERENCES medication_catalog(id) ON DELETE SET NULL,
  error_message       TEXT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_system, source_identifier, content_hash)
);

CREATE INDEX IF NOT EXISTS idx_medication_source_records_batch
  ON medication_source_records (import_batch_id);

CREATE INDEX IF NOT EXISTS idx_medication_source_records_catalog
  ON medication_source_records (medication_catalog_id)
  WHERE medication_catalog_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- medication_catalog extensions
-- ---------------------------------------------------------------------------

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS source_system TEXT NULL
    CHECK (source_system IS NULL OR source_system IN (
      'BDPM', 'EMA', 'CNS_LU', 'VIDAL', 'INTERNAL'
    ));

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS source_identifier TEXT NULL;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS atc_code TEXT NULL;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS normalized_display_name TEXT NULL;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS brand_name TEXT NULL;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS generic_name TEXT NULL;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS prescription_required BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS marketing_authorization_status TEXT NULL;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS package_unit_count NUMERIC(12, 2) NULL;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS package_unit_type TEXT NULL;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS ema_product_number TEXT NULL;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS language TEXT NULL;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS import_batch_id UUID NULL
    REFERENCES medication_import_batches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_medication_catalog_source
  ON medication_catalog (source_system, source_identifier)
  WHERE source_identifier IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_medication_catalog_atc
  ON medication_catalog (atc_code)
  WHERE atc_code IS NOT NULL;

COMMENT ON TABLE medication_import_batches IS
  'Tracks medication databank import runs (BDPM, EMA, CNS_LU, etc.).';

COMMENT ON TABLE medication_source_records IS
  'Per-row import audit with content hash for idempotent apply.';
