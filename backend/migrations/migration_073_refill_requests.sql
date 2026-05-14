-- Migration 073: Refill Requests
--
-- A refill request is the patient's (or the system's auto-issued) ask for
-- a new dispense within a recurring_prescription_plan. The doctor approves
-- or rejects; on approval, a fresh pharmacy_orders row is created.
--
-- `triggered_by` is who initiated the request — the patient, the system
-- (RefillReminderJob), or in rare cases the pharmacist.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS refill_requests (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recurring_plan_id           UUID NOT NULL REFERENCES recurring_prescription_plans(id) ON DELETE CASCADE,
  prescription_item_id        UUID NOT NULL REFERENCES prescription_items(id) ON DELETE CASCADE,
  patient_id                  UUID NOT NULL,

  triggered_by                TEXT NOT NULL
                                CHECK (triggered_by IN ('patient', 'system', 'pharmacist')),

  status                      TEXT NOT NULL DEFAULT 'pending_doctor_approval'
                                CHECK (status IN (
                                  'pending_doctor_approval',
                                  'approved',
                                  'rejected',
                                  'sent_to_pharmacy',
                                  'cancelled',
                                  'fulfilled'
                                )),

  pharmacy_tenant_id          UUID NULL,
  resulting_order_id          UUID NULL REFERENCES pharmacy_orders(id),

  doctor_decision_user_id     UUID NULL,
  doctor_decision_at          TIMESTAMPTZ NULL,
  doctor_rejection_reason     TEXT NULL,

  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refill_requests_plan
  ON refill_requests (recurring_plan_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_refill_requests_patient_status
  ON refill_requests (patient_id, status);
CREATE INDEX IF NOT EXISTS idx_refill_requests_pending_doctor
  ON refill_requests (status)
  WHERE status = 'pending_doctor_approval';
CREATE INDEX IF NOT EXISTS idx_refill_requests_resulting_order
  ON refill_requests (resulting_order_id)
  WHERE resulting_order_id IS NOT NULL;

-- Back-fill the deferred FK on pharmacy_orders.refill_request_id (declared
-- in migration_065). NOT VALID so we don't validate pre-existing rows (none
-- yet, but the migration must be safe to re-run on populated databases).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'pharmacy_orders_refill_request_fk'
  ) THEN
    ALTER TABLE pharmacy_orders
      ADD CONSTRAINT pharmacy_orders_refill_request_fk
      FOREIGN KEY (refill_request_id) REFERENCES refill_requests(id) ON DELETE SET NULL
      NOT VALID;
  END IF;
END$$;

CREATE OR REPLACE FUNCTION trg_refill_requests_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_refill_requests_updated_at ON refill_requests;
CREATE TRIGGER trg_refill_requests_updated_at
  BEFORE UPDATE ON refill_requests
  FOR EACH ROW
  EXECUTE FUNCTION trg_refill_requests_updated_at();
