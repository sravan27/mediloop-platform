-- ===========================================================================
-- migration_078_pharmacy_preparation_columns.sql
--
-- Phase 2 PR 4 — pharmacy preparation vertical slice.
--
-- One concern only: stamp **when** and **by whom** a preparation was
-- started on a pharmacy_prescription_inbox row. The actual `preparing`
-- status value already exists in the CHECK constraint shipped in
-- migration_077, so this migration is purely additive — two nullable
-- columns plus an index used by the pharmacy "in-flight preparations"
-- list view.
--
-- Out of scope (PR 5 onwards):
--   - Persisting the per-line availability snapshot. Availability is
--     computed live from `pharmacy_stock_items` + `supplier_orders` on
--     every read; the audit log captures snapshots for compliance, so
--     a dedicated table can wait until basket assembly needs it.
--   - Stock deduction / reservation. PR 4 is read-only against stock.
--
-- Idempotency
--   `IF NOT EXISTS` clauses everywhere. Re-running on a partially
--   migrated DB is a no-op.
-- ===========================================================================

BEGIN;

ALTER TABLE pharmacy_prescription_inbox
  ADD COLUMN IF NOT EXISTS preparation_started_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS preparation_started_by_membership_id UUID NULL;

COMMENT ON COLUMN pharmacy_prescription_inbox.preparation_started_at IS
  'Stamped when the pharmacy flipped the row from accepted -> preparing. '
  'Used both for UX (sort by oldest in-flight) and for audit. Null until '
  'the pharmacy starts preparation.';

COMMENT ON COLUMN pharmacy_prescription_inbox.preparation_started_by_membership_id IS
  'Acting pharmacist membership at preparation-start time (Option C). '
  'Null on legacy rows or when the active context did not carry one.';

-- Powers "GET /api/pharmacy/prescriptions?status=preparing" sorted by
-- oldest in-flight first — a natural pharmacist queue. Partial so the
-- index only stores the in-flight slice.
CREATE INDEX IF NOT EXISTS idx_pharmacy_prescription_inbox_in_flight_preparations
  ON pharmacy_prescription_inbox (pharmacy_tenant_id, preparation_started_at)
  WHERE status = 'preparing' AND preparation_started_at IS NOT NULL;

COMMIT;
