-- Migration 103: Structured dosage / posology on prescription line items (additive).
--
-- JSONB document validated in application code; legacy scalar columns remain.

ALTER TABLE prescription_items
  ADD COLUMN IF NOT EXISTS structured_dosage JSONB NULL;

COMMENT ON COLUMN prescription_items.structured_dosage IS
  'Structured posology (schema v1): dose, frequency, duration, route, instructions. Legacy columns remain for backward compatibility.';

CREATE INDEX IF NOT EXISTS idx_prescription_items_structured_dosage
  ON prescription_items USING gin (structured_dosage)
  WHERE structured_dosage IS NOT NULL;
