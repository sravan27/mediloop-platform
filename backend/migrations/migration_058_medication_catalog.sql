-- Migration 058: Internal Medication Catalog
--
-- Lightweight reference table populated manually for MVP. Designed so that
-- French BDPM (CIS/CIP/ATC) and Luxembourg/EU sources can be imported later
-- without schema changes — they just write to the same columns with different
-- `code_system` values.
--
-- Spec references:
--   - 03_prescription_creation_flow (Step 3 — medication lookup)
--   - 06_pharmacy_stock_management (generic_group_code surface)
--   - 07_order_preparation_and_substitution (substitution rules)
--
-- Codes are unique per (code, code_system) pair to allow the same product to
-- exist under multiple coding systems (e.g. CIP13 and ATC).

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE IF NOT EXISTS medication_catalog (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code                 TEXT NOT NULL,
  code_system          TEXT NOT NULL
                        CHECK (code_system IN ('CIS', 'CIP', 'CIP13', 'ATC', 'UCD', 'LU_NATIONAL', 'internal')),
  name                 CITEXT NOT NULL,
  active_substance     TEXT NULL,
  dosage_form          TEXT NULL,
  strength             TEXT NULL,
  route                TEXT NULL,
  box_size             NUMERIC(12, 2) NULL,
  unit                 TEXT NULL,
  generic_group_code   TEXT NULL,
  is_generic           BOOLEAN NOT NULL DEFAULT false,
  is_controlled        BOOLEAN NOT NULL DEFAULT false,
  requires_secure_flow BOOLEAN NOT NULL DEFAULT false,
  country_code         TEXT NULL CHECK (country_code IS NULL OR country_code IN ('FR', 'LU')),
  reimbursement_rate   NUMERIC(5, 2) NULL,
  metadata             JSONB NOT NULL DEFAULT '{}'::jsonb,
  source               TEXT NOT NULL DEFAULT 'manual',
  is_active            BOOLEAN NOT NULL DEFAULT true,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (code, code_system)
);

CREATE INDEX IF NOT EXISTS idx_medication_catalog_name
  ON medication_catalog USING gin (to_tsvector('simple', name));

CREATE INDEX IF NOT EXISTS idx_medication_catalog_active_substance
  ON medication_catalog (active_substance)
  WHERE active_substance IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_medication_catalog_generic_group
  ON medication_catalog (generic_group_code)
  WHERE generic_group_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_medication_catalog_country
  ON medication_catalog (country_code, is_active)
  WHERE is_active;
