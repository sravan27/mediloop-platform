-- Migration 102: Medication catalog marketplace profile (master catalog eligibility)
--
-- Centralizes OTC / parapharmacy / public marketplace eligibility on medication_catalog.
-- See docs/architecture/pharmacy-catalog-marketplace-architecture.md

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS is_otc BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS is_parapharmacy BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS is_marketplace_eligible BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE medication_catalog
  ADD COLUMN IF NOT EXISTS marketplace_block_reason TEXT NULL
    CHECK (
      marketplace_block_reason IS NULL
      OR marketplace_block_reason IN (
        'prescription_required',
        'secured_prescription',
        'controlled_substance'
      )
    );

CREATE INDEX IF NOT EXISTS idx_medication_catalog_marketplace_eligible
  ON medication_catalog (is_marketplace_eligible)
  WHERE is_marketplace_eligible = true;

-- Backfill from legacy regulatory flags (idempotent).
UPDATE medication_catalog
SET
  marketplace_block_reason = CASE
    WHEN is_controlled THEN 'controlled_substance'
    WHEN requires_secure_flow THEN 'secured_prescription'
    WHEN prescription_required THEN 'prescription_required'
    ELSE NULL
  END,
  is_otc = (
    NOT COALESCE(prescription_required, false)
    AND NOT COALESCE(requires_secure_flow, false)
    AND NOT COALESCE(is_controlled, false)
  ),
  is_parapharmacy = false,
  is_marketplace_eligible = (
    NOT COALESCE(prescription_required, false)
    AND NOT COALESCE(requires_secure_flow, false)
    AND NOT COALESCE(is_controlled, false)
  )
;

COMMENT ON COLUMN medication_catalog.is_otc IS
  'Non-prescription pharmacy medicine (operational catalog classification).';

COMMENT ON COLUMN medication_catalog.is_parapharmacy IS
  'Parapharmacy / wellness-style product in the professional master catalog.';

COMMENT ON COLUMN medication_catalog.is_marketplace_eligible IS
  'May appear in pharmacy marketplace management when linked to stock (compliance permitting).';

COMMENT ON COLUMN medication_catalog.marketplace_block_reason IS
  'When set, product cannot be public marketplace-listed (Rx/secured/controlled).';
