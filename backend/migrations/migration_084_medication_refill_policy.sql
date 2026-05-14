-- Migration 084: Medication Refill Policy
--
-- Phase B (adherence engine) — per-medication overrides for the
-- dynamic refill buffer described in Mediloop's adherence spec §2.3.
--
-- The default buffer is computed in TypeScript:
--
--   reminder_buffer_days =
--     max(
--       global_minimum_buffer_days = 5,
--       doctor_approval_buffer_days     (= 2)
--       + pharmacy_preparation_buffer_days (= 1)
--       + delivery_buffer_days           (= 1)
--       + safety_margin_days              (= 2)
--     )
--
-- A row in this table replaces ONE or more of those constants for a
-- specific medication. Match precedence (resolver-side):
--
--   1. drug_code      (most specific — e.g. CIS-1234567)
--   2. generic_group_code   (covers brand + generics in the same group)
--
-- The resolver falls back to the TS defaults when no row matches.
--
-- A NULL column means "use the default" — only the explicit overrides
-- on the row are applied. The CHECK constraint requires every override
-- column that IS set to be non-negative.
--
-- Why no tenant scope yet
-- -----------------------
-- For MVP this is a global product policy; veterinary or specialty
-- pharmacy chains may later want tenant overrides via a follow-up
-- migration that adds an optional tenant_id column and an index.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS medication_refill_policy (
  id                                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Match keys (at least one must be set).
  generic_group_code                  TEXT NULL,
  drug_code                           TEXT NULL,

  -- Override columns (NULL = inherit default).
  reminder_buffer_days                INTEGER NULL,
  doctor_approval_buffer_days         INTEGER NULL,
  pharmacy_preparation_buffer_days    INTEGER NULL,
  delivery_buffer_days                INTEGER NULL,
  safety_margin_days                  INTEGER NULL,

  -- Flags surfaced as metadata for the resolver / UI. They DO NOT
  -- change the math directly — they let the resolver bump the buffer
  -- for controlled / cold-chain medications when no explicit override
  -- is set.
  is_controlled_substance             BOOLEAN NOT NULL DEFAULT FALSE,
  is_cold_chain                       BOOLEAN NOT NULL DEFAULT FALSE,

  notes                               TEXT NULL,

  created_at                          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                          TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT medication_refill_policy_match_key_set CHECK (
    generic_group_code IS NOT NULL OR drug_code IS NOT NULL
  ),
  CONSTRAINT medication_refill_policy_non_negative CHECK (
    (reminder_buffer_days             IS NULL OR reminder_buffer_days             >= 0)
    AND (doctor_approval_buffer_days     IS NULL OR doctor_approval_buffer_days     >= 0)
    AND (pharmacy_preparation_buffer_days IS NULL OR pharmacy_preparation_buffer_days >= 0)
    AND (delivery_buffer_days            IS NULL OR delivery_buffer_days            >= 0)
    AND (safety_margin_days              IS NULL OR safety_margin_days              >= 0)
  )
);

-- Each match key has at most one active row. We use partial unique
-- indexes so the "either-or" pattern stays clean and rows where the
-- key is NULL don't collide.
CREATE UNIQUE INDEX IF NOT EXISTS uq_med_refill_policy_drug_code
  ON medication_refill_policy (drug_code)
  WHERE drug_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_med_refill_policy_generic_code
  ON medication_refill_policy (generic_group_code)
  WHERE generic_group_code IS NOT NULL;

CREATE OR REPLACE FUNCTION trg_medication_refill_policy_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_medication_refill_policy_updated_at
  ON medication_refill_policy;
CREATE TRIGGER trg_medication_refill_policy_updated_at
  BEFORE UPDATE ON medication_refill_policy
  FOR EACH ROW
  EXECUTE FUNCTION trg_medication_refill_policy_updated_at();

COMMENT ON TABLE medication_refill_policy IS
  'Per-medication overrides for the dynamic refill-buffer formula (Phase B adherence engine).';
