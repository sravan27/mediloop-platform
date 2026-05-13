-- ===========================================================================
-- migration_079_pharmacy_order_basket.sql
--
-- Phase 2 PR 5 — pharmacy order assembly (basket).
--
-- Adds the columns + constraints needed to model the pharmacist's
-- working basket on top of `pharmacy_orders` + `pharmacy_order_items`:
--
--   1. `pharmacy_orders.assembled_at`              — timestamp of the
--      last basket save. Reset every time the pharmacist re-assembles
--      so the audit log can answer "when did the pharmacist last
--      touch this order?".
--   2. `pharmacy_orders.assembled_by_membership_id` — acting
--      pharmacist membership at last-assemble time (Option C).
--   3. `pharmacy_order_items.patient_choice`       — recorded patient
--      intent on substitution / timing / transfer. Distinct from
--      `is_generic_substitution` (which is the *pharmacist's*
--      dispense decision); patient_choice captures the *patient's*
--      reaction to it.
--   4. Quantity check relaxed from `> 0` to `>= 0` so unavailable /
--      deferred lines can be persisted as basket rows (qty=0)
--      instead of being silently omitted.
--   5. Adds `deferred` to the item-status CHECK.
--   6. Partial unique on `pharmacy_orders` enforcing one OPEN order
--      per (prescription, pharmacy). The "open" filter is the set of
--      lifecycle states where the pharmacist is still composing /
--      awaiting patient / awaiting payment — anything past `paid` or
--      `cancelled` drops out of the index, which lets a rare
--      "re-route after cancel" flow create a fresh draft.
--   7. Unique `pharmacy_order_items (order_id, prescription_item_id)`
--      — one row per prescription line per order. Drives the
--      idempotent UPSERT in the assembly service.
--
-- All changes are additive / idempotent. Re-runs are no-ops.
-- ===========================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- pharmacy_orders: assembly timestamps + open-order uniqueness
-- ---------------------------------------------------------------------------

ALTER TABLE pharmacy_orders
  ADD COLUMN IF NOT EXISTS assembled_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS assembled_by_membership_id UUID NULL;

COMMENT ON COLUMN pharmacy_orders.assembled_at IS
  'Set every time the pharmacist saves the basket (idempotent assemble). '
  'Null while no basket has been composed yet.';

COMMENT ON COLUMN pharmacy_orders.assembled_by_membership_id IS
  'Acting pharmacist membership at last basket save (Option C). '
  'May differ from created_by_membership_id if a colleague reopens '
  'the basket before payment.';

CREATE UNIQUE INDEX IF NOT EXISTS idx_pharmacy_orders_open_per_prescription_pharmacy
  ON pharmacy_orders (prescription_id, pharmacy_tenant_id)
  WHERE status IN (
    'draft',
    'awaiting_patient_confirmation',
    'awaiting_payment'
  );

COMMENT ON INDEX idx_pharmacy_orders_open_per_prescription_pharmacy IS
  'At most one OPEN pharmacy_orders row per (prescription, pharmacy). '
  'Drives idempotent basket assembly: re-assembling looks up via this '
  'index and UPDATEs in place instead of duplicating.';

-- ---------------------------------------------------------------------------
-- pharmacy_order_items: relax qty, add status value + patient_choice
-- ---------------------------------------------------------------------------

-- Drop the old quantity check and recreate as >= 0 so unavailable /
-- deferred lines (qty=0) can persist. Wrap in DO so we don't fail when
-- the original constraint name varies between local dev and prod.
DO $$
DECLARE
  ck_name TEXT;
BEGIN
  SELECT conname
    INTO ck_name
    FROM pg_constraint
   WHERE conrelid = 'public.pharmacy_order_items'::regclass
     AND contype = 'c'
     AND pg_get_constraintdef(oid) ILIKE '%quantity > %';
  IF ck_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.pharmacy_order_items DROP CONSTRAINT %I', ck_name);
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'pharmacy_order_items_quantity_nonneg_chk'
  ) THEN
    ALTER TABLE pharmacy_order_items
      ADD CONSTRAINT pharmacy_order_items_quantity_nonneg_chk
        CHECK (quantity >= 0);
  END IF;
END$$;

-- Same trick for the status CHECK — add `deferred` to the allowed
-- values. We rebuild the constraint (only the legacy nameless one)
-- to keep the canonical set of enum values in one place.
DO $$
DECLARE
  ck_name TEXT;
BEGIN
  SELECT conname
    INTO ck_name
    FROM pg_constraint
   WHERE conrelid = 'public.pharmacy_order_items'::regclass
     AND contype = 'c'
     AND conname <> 'pharmacy_order_items_status_chk'
     AND pg_get_constraintdef(oid) ILIKE '%status IN%';
  IF ck_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.pharmacy_order_items DROP CONSTRAINT %I', ck_name);
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'pharmacy_order_items_status_chk'
  ) THEN
    ALTER TABLE pharmacy_order_items
      ADD CONSTRAINT pharmacy_order_items_status_chk
        CHECK (status IN (
          'selected',
          'unavailable',
          'ordered_from_supplier',
          'substituted',
          'deferred',
          'cancelled',
          'dispensed'
        ));
  END IF;
END$$;

ALTER TABLE pharmacy_order_items
  ADD COLUMN IF NOT EXISTS patient_choice TEXT NULL;

-- Patient choice CHECK — keep the enum tight at the DB layer so any
-- future writer (cron, manual fix-up) can't smuggle invalid values
-- through. NULL is explicitly allowed for lines where no patient
-- interaction was needed (e.g. exact medication, full quantity).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'pharmacy_order_items_patient_choice_chk'
  ) THEN
    ALTER TABLE pharmacy_order_items
      ADD CONSTRAINT pharmacy_order_items_patient_choice_chk
        CHECK (
          patient_choice IS NULL
          OR patient_choice IN (
            'accepted_generic',
            'refused_generic',
            'wants_later_delivery',
            'transfer_remaining_to_other_pharmacy'
          )
        );
  END IF;
END$$;

COMMENT ON COLUMN pharmacy_order_items.patient_choice IS
  'Recorded patient intent on this basket line. Distinct from '
  'is_generic_substitution (the pharmacist''s dispense decision); '
  'this captures the patient''s reaction. NULL when no patient '
  'interaction was needed (e.g. exact medication, full quantity).';

CREATE UNIQUE INDEX IF NOT EXISTS idx_pharmacy_order_items_unique_per_prescription_item
  ON pharmacy_order_items (order_id, prescription_item_id);

COMMENT ON INDEX idx_pharmacy_order_items_unique_per_prescription_item IS
  'One pharmacy_order_items row per prescription line per order. '
  'Drives the ON CONFLICT clause in the idempotent basket UPSERT.';

COMMIT;
