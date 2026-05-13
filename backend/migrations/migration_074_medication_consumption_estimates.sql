-- Migration 074: Medication Consumption Estimates
--
-- Output of the RefillReminderJob (Phase 5). Estimates when a patient is
-- expected to run out of a given recurring medication so notifications can
-- be sent ahead of time. Updated periodically; latest row per
-- recurring_plan wins.
--
-- Why a separate table (vs a column on recurring_prescription_plans):
-- estimates can change frequently and we want a historical trail for the
-- patient-facing "next refill in ~5 days" UI.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS medication_consumption_estimates (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recurring_plan_id           UUID NOT NULL REFERENCES recurring_prescription_plans(id) ON DELETE CASCADE,
  prescription_item_id        UUID NOT NULL REFERENCES prescription_items(id) ON DELETE CASCADE,
  patient_id                  UUID NOT NULL,

  estimated_quantity_remaining NUMERIC(12, 2) NOT NULL CHECK (estimated_quantity_remaining >= 0),
  estimated_days_remaining     INTEGER NOT NULL CHECK (estimated_days_remaining >= 0),
  estimated_run_out_date       DATE NOT NULL,

  -- Where the estimate came from: prescribed quantity + dosage formula, or
  -- a patient-reported actual remaining count.
  estimate_source              TEXT NOT NULL
                                 CHECK (estimate_source IN ('dosage_formula', 'patient_reported', 'pharmacy_reported')),

  computed_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_consumption_estimates_plan
  ON medication_consumption_estimates (recurring_plan_id, computed_at DESC);
CREATE INDEX IF NOT EXISTS idx_consumption_estimates_patient
  ON medication_consumption_estimates (patient_id, estimated_run_out_date);
CREATE INDEX IF NOT EXISTS idx_consumption_estimates_due_soon
  ON medication_consumption_estimates (estimated_run_out_date)
  WHERE estimated_days_remaining <= 14;
