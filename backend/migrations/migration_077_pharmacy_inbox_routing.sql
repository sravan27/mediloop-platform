-- ===========================================================================
-- migration_077_pharmacy_inbox_routing.sql
--
-- Phase 2 PR 3 — pharmacy inbox + patient-controlled routing.
--
-- Two schema changes land here:
--
--   1. `auth.users.preferred_pharmacy_tenant_id`
--      The patient's default fulfilment pharmacy. Nullable. When a
--      patient calls `POST /api/prescriptions/:id/route-to-pharmacy`
--      with no body, the service falls back to this value. Setting
--      this field is a separate user-preferences route (out of scope
--      for PR 3 — the column is just provisioned here).
--
--   2. `pharmacy_prescription_inbox` re-alignment
--      The original migration_064 shipped an exploratory status enum
--      (`new | viewed | preparing | waiting_patient_choice | …`) that
--      was never wired to a service. Phase 2 redefines the lifecycle
--      around the patient-routing model:
--
--        received  ← patient routed the signed prescription here
--        accepted  ← pharmacy accepted responsibility
--        rejected  ← pharmacy refused (patient can re-route to another)
--        preparing ← (future PR) pharmacy is filling the order
--        ready     ← (future PR) ready for pickup
--        dispensed ← (future PR) handed to patient
--        cancelled ← (future PR) hard stop (e.g. prescription cancelled
--                    by prescriber after routing)
--
--      We replace the CHECK constraint, retire the legacy default
--      (`'new'` → `'received'`), and add Option-C attribution columns
--      so audit can answer "which membership accepted / rejected".
--
-- Idempotency
--   Every step uses an EXISTS guard or `IF [NOT] EXISTS` so re-running
--   on a partially-migrated DB is a safe no-op. Row migration is also
--   conservative: we only rewrite legacy statuses, never current ones.
-- ===========================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. auth.users.preferred_pharmacy_tenant_id
-- ---------------------------------------------------------------------------

ALTER TABLE auth.users
  ADD COLUMN IF NOT EXISTS preferred_pharmacy_tenant_id UUID NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'auth_users_preferred_pharmacy_tenant_fk'
  ) THEN
    ALTER TABLE auth.users
      ADD CONSTRAINT auth_users_preferred_pharmacy_tenant_fk
      FOREIGN KEY (preferred_pharmacy_tenant_id)
      REFERENCES public.tenants(id)
      ON DELETE SET NULL;
  END IF;
END $$;

COMMENT ON COLUMN auth.users.preferred_pharmacy_tenant_id IS
  'Patient default fulfilment pharmacy. Falls back here when the patient '
  'routes a prescription with no override. FK to public.tenants. '
  'A separate user-preferences route writes this column (out of PR 3 scope).';

-- ---------------------------------------------------------------------------
-- 2. pharmacy_prescription_inbox
-- ---------------------------------------------------------------------------

-- 2a. Migrate any legacy status rows BEFORE tightening the CHECK
--     constraint so the ALTER doesn't fail on pre-existing data.
--     There should be no rows in development DBs (this table was
--     never wired to a service), but the UPDATE is a no-op if so.
UPDATE pharmacy_prescription_inbox
   SET status = 'received'
 WHERE status IN ('new', 'viewed');

UPDATE pharmacy_prescription_inbox
   SET status = 'accepted'
 WHERE status IN ('partially_fulfilled', 'fulfilled');

UPDATE pharmacy_prescription_inbox
   SET status = 'rejected'
 WHERE status IN ('waiting_patient_choice', 'transferred');

-- 'preparing' and 'cancelled' map 1:1 — no rewrite.

-- 2b. Replace the CHECK constraint with the Phase 2 enum.
--     Drop both possible legacy names defensively.
ALTER TABLE pharmacy_prescription_inbox
  DROP CONSTRAINT IF EXISTS pharmacy_prescription_inbox_status_check;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'pharmacy_prescription_inbox_status_check_v2'
  ) THEN
    ALTER TABLE pharmacy_prescription_inbox
      ADD CONSTRAINT pharmacy_prescription_inbox_status_check_v2
      CHECK (status IN (
        'received',
        'accepted',
        'rejected',
        'preparing',
        'ready',
        'dispensed',
        'cancelled'
      ));
  END IF;
END $$;

ALTER TABLE pharmacy_prescription_inbox
  ALTER COLUMN status SET DEFAULT 'received';

-- 2c. Option-C attribution + lifecycle columns.
ALTER TABLE pharmacy_prescription_inbox
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS routed_by_membership_id UUID NULL,
  ADD COLUMN IF NOT EXISTS accepted_by_membership_id UUID NULL,
  ADD COLUMN IF NOT EXISTS rejected_by_membership_id UUID NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 2d. Patient id is denormalised onto the inbox row so pharmacy reads
--     don't have to join `prescriptions` just to filter by patient.
--     Nullable for legacy rows; the routing service always populates it.
ALTER TABLE pharmacy_prescription_inbox
  ADD COLUMN IF NOT EXISTS patient_id UUID NULL;

COMMENT ON COLUMN pharmacy_prescription_inbox.patient_id IS
  'Denormalised from prescriptions.patient_id at routing time. Lets the '
  'pharmacy filter "all inboxes for patient X" without joining.';

-- 2e. `updated_at` trigger so accept/reject can keep the column fresh
--     without each repo method having to remember to write it. The
--     application also sets it explicitly, but the trigger is a
--     belt-and-braces guard against future repo bugs.
CREATE OR REPLACE FUNCTION pharmacy_prescription_inbox_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pharmacy_prescription_inbox_set_updated_at
  ON pharmacy_prescription_inbox;
CREATE TRIGGER trg_pharmacy_prescription_inbox_set_updated_at
  BEFORE UPDATE ON pharmacy_prescription_inbox
  FOR EACH ROW
  EXECUTE FUNCTION pharmacy_prescription_inbox_set_updated_at();

-- 2f. Useful indexes for the read paths the service introduces.
--     The existing `idx_pharmacy_prescription_inbox_pharmacy_status`
--     covers the main pharmacy-list query; this adds a partial index
--     for the "already-accepted-anywhere?" check.
CREATE INDEX IF NOT EXISTS idx_pharmacy_prescription_inbox_accepted_for_rx
  ON pharmacy_prescription_inbox (prescription_id)
  WHERE status IN ('accepted', 'preparing', 'ready', 'dispensed');

CREATE INDEX IF NOT EXISTS idx_pharmacy_prescription_inbox_patient
  ON pharmacy_prescription_inbox (patient_id, created_at DESC)
  WHERE patient_id IS NOT NULL;

COMMIT;
