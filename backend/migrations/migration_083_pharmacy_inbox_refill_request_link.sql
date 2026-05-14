-- ===========================================================================
-- migration_083_pharmacy_inbox_refill_request_link.sql
--
-- Phase 2 PR 9 — recurring prescriptions + refill reminder engine.
--
-- One small schema change so an approved refill request can re-enter the
-- existing pharmacy flow through `pharmacy_prescription_inbox` (PR-9
-- design Choice A4 — re-use inbox, no special-case bypass).
--
-- Why this is needed
-- ------------------
-- migration_064 created a UNIQUE (prescription_id, pharmacy_tenant_id)
-- constraint to enforce "at most one inbox row per (prescription,
-- pharmacy) pair". That was correct for the first dispense, but it
-- physically prevents a SECOND inbox row from existing for the same
-- prescription/pharmacy pair on refill — and chronic prescriptions are
-- exactly that flow: same prescription, same pharmacy, N dispenses.
--
-- The fix is to widen the uniqueness key by `refill_request_id` and
-- split it into two partial unique indexes (NULL-aware):
--
--   - exactly ONE initial-dispense row per (prescription, pharmacy):
--     UNIQUE (prescription_id, pharmacy_tenant_id) WHERE
--       refill_request_id IS NULL
--
--   - exactly ONE inbox row per approved refill_request (an approved
--     refill can be routed to exactly one pharmacy, but a future ops
--     "re-route after rejection" PR may need a different shape; we keep
--     that future flexibility by partial-indexing on the FK directly):
--     UNIQUE (refill_request_id) WHERE refill_request_id IS NOT NULL
--
-- Initial-dispense rows continue to look exactly like they did before
-- this migration (refill_request_id IS NULL), so all existing PR-3 and
-- PR-4 code paths are unaffected.
--
-- Idempotency
-- -----------
-- Every step uses an `IF [NOT] EXISTS` / `DO $$ ... END $$` guard so
-- re-running the migration is a safe no-op.
-- ===========================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. refill_request_id column (nullable; NULL = first dispense).
-- ---------------------------------------------------------------------------

ALTER TABLE pharmacy_prescription_inbox
  ADD COLUMN IF NOT EXISTS refill_request_id UUID NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'pharmacy_prescription_inbox_refill_request_fk'
  ) THEN
    ALTER TABLE pharmacy_prescription_inbox
      ADD CONSTRAINT pharmacy_prescription_inbox_refill_request_fk
      FOREIGN KEY (refill_request_id)
      REFERENCES refill_requests(id)
      ON DELETE SET NULL;
  END IF;
END $$;

COMMENT ON COLUMN pharmacy_prescription_inbox.refill_request_id IS
  'Phase 2 PR 9. NULL for the original signed-prescription dispense '
  'routing; populated when a doctor/vet-approved refill_request '
  'creates a fresh inbox row pointing at the same prescription. '
  'A future "transfer remaining" PR may also use it.';

-- ---------------------------------------------------------------------------
-- 2. Replace the legacy UNIQUE (prescription_id, pharmacy_tenant_id)
--    with NULL-aware partial unique indexes.
-- ---------------------------------------------------------------------------

-- migration_064 declared the UNIQUE inline on the table, which Postgres
-- materialised as a constraint named
-- `pharmacy_prescription_inbox_prescription_id_pharmacy_tenant_id_key`.
-- Drop both possible spellings defensively.
ALTER TABLE pharmacy_prescription_inbox
  DROP CONSTRAINT IF EXISTS pharmacy_prescription_inbox_prescription_id_pharmacy_tenant_id_key;
ALTER TABLE pharmacy_prescription_inbox
  DROP CONSTRAINT IF EXISTS pharmacy_prescription_inbox_pres_pharma_unique;

-- 2a. Initial dispense: at most ONE row per (prescription, pharmacy).
CREATE UNIQUE INDEX IF NOT EXISTS idx_pharmacy_inbox_initial_unique
  ON pharmacy_prescription_inbox (prescription_id, pharmacy_tenant_id)
  WHERE refill_request_id IS NULL;

-- 2b. Refill: at most ONE inbox row per approved refill_request.
CREATE UNIQUE INDEX IF NOT EXISTS idx_pharmacy_inbox_refill_unique
  ON pharmacy_prescription_inbox (refill_request_id)
  WHERE refill_request_id IS NOT NULL;

-- 2c. Lookup index for "find the inbox row a refill request landed in".
--     Non-unique because it's intentionally a 1:1 path; the unique
--     partial index above already guards the invariant. This second
--     index is just to keep the read planner simple in the join from
--     refill_request -> inbox row.
CREATE INDEX IF NOT EXISTS idx_pharmacy_inbox_refill_request
  ON pharmacy_prescription_inbox (refill_request_id)
  WHERE refill_request_id IS NOT NULL;

COMMIT;
