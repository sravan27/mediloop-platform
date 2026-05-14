-- Migration 072: Recurring Prescription Plans
--
-- One plan per (recurring prescription, prescription line) tuple. Records:
--   - the consumption pattern the doctor approved
--   - the number of allowed refills in the cycle
--   - lifecycle (active / paused / ended / cancelled)
--
-- Spec ref: 05_recurring_prescriptions_and_refill.
--
-- Why a separate table from prescriptions: a single prescription may have
-- several lines, only some of which are renewable, and pause/resume is a
-- per-line concept ("paused antibiotic, continued blood-pressure medication").

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS recurring_prescription_plans (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id             UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  prescription_item_id        UUID NOT NULL REFERENCES prescription_items(id) ON DELETE CASCADE,
  patient_id                  UUID NOT NULL,

  cycle_type                  TEXT NOT NULL
                                CHECK (cycle_type IN ('days_supply', 'monthly', 'custom')),
  cycle_days                  INTEGER NULL CHECK (cycle_days IS NULL OR cycle_days > 0),
  total_allowed_refills       INTEGER NOT NULL CHECK (total_allowed_refills > 0),
  refills_used                INTEGER NOT NULL DEFAULT 0 CHECK (refills_used >= 0),

  start_date                  DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date                    DATE NULL,
  next_eligible_refill_date   DATE NULL,

  status                      TEXT NOT NULL DEFAULT 'active'
                                CHECK (status IN ('active', 'paused', 'ended', 'cancelled')),

  -- Optional doctor-side guardrails.
  requires_doctor_approval_each_time BOOLEAN NOT NULL DEFAULT TRUE,
  notes                       TEXT NULL,

  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- A prescription_item can have at most one active recurring plan at a time.
  -- Enforced by a partial unique index below rather than a UNIQUE constraint
  -- so we can keep historical ended/cancelled plans alongside active ones.
  CHECK (refills_used <= total_allowed_refills)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_recurring_plans_active_per_item
  ON recurring_prescription_plans (prescription_item_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_recurring_plans_patient_status
  ON recurring_prescription_plans (patient_id, status);
CREATE INDEX IF NOT EXISTS idx_recurring_plans_prescription
  ON recurring_prescription_plans (prescription_id);
CREATE INDEX IF NOT EXISTS idx_recurring_plans_next_eligible
  ON recurring_prescription_plans (next_eligible_refill_date)
  WHERE status = 'active' AND next_eligible_refill_date IS NOT NULL;

CREATE OR REPLACE FUNCTION trg_recurring_plans_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_recurring_plans_updated_at ON recurring_prescription_plans;
CREATE TRIGGER trg_recurring_plans_updated_at
  BEFORE UPDATE ON recurring_prescription_plans
  FOR EACH ROW
  EXECUTE FUNCTION trg_recurring_plans_updated_at();
