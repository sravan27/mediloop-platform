-- Migration 060: Prescription Items
--
-- One row per prescribed medication / product. Cascade-deletes with parent.
--
-- Coding strategy: medication_code + medication_code_system mirrors the
-- coding shape from medication_catalog (see migration_058). The medication
-- doesn't have to exist in medication_catalog (e.g. free-text fallback or
-- pre-import periods), but the pair stays consistent so future migrations
-- can backfill.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS prescription_items (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id          UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,

  -- Identification & metadata.
  medication_code          TEXT NOT NULL,
  medication_code_system   TEXT NOT NULL
                            CHECK (medication_code_system IN
                              ('CIS', 'CIP', 'CIP13', 'ATC', 'UCD', 'LU_NATIONAL', 'internal')),
  medication_name          TEXT NOT NULL,
  active_substance         TEXT NULL,
  dosage_form              TEXT NULL,
  strength                 TEXT NULL,

  -- Quantities & posology.
  prescribed_quantity      NUMERIC(12, 2) NOT NULL CHECK (prescribed_quantity > 0),
  unit                     TEXT NOT NULL,
  box_size                 NUMERIC(12, 2) NULL,
  dose_amount              NUMERIC(12, 4) NULL,
  dose_unit                TEXT NULL,
  frequency_per_day        NUMERIC(12, 4) NULL,
  duration_days            INTEGER NULL CHECK (duration_days IS NULL OR duration_days > 0),
  route                    TEXT NULL,

  -- Substitution & control.
  substitution_allowed     BOOLEAN NOT NULL DEFAULT TRUE,
  generic_group_code       TEXT NULL,
  is_controlled_or_secured BOOLEAN NOT NULL DEFAULT FALSE,

  -- Free-text instructions to the patient.
  instructions             TEXT NULL,

  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prescription_items_prescription
  ON prescription_items (prescription_id);
CREATE INDEX IF NOT EXISTS idx_prescription_items_medication_code
  ON prescription_items (medication_code, medication_code_system);
CREATE INDEX IF NOT EXISTS idx_prescription_items_generic_group
  ON prescription_items (generic_group_code)
  WHERE generic_group_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_prescription_items_controlled
  ON prescription_items (is_controlled_or_secured)
  WHERE is_controlled_or_secured = TRUE;
