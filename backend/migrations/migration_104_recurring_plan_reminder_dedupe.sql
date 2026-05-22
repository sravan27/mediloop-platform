-- Migration 104: reminder sweep dedupe metadata on recurring plans.
-- Foundation only — supports scheduling-hint sweep without auto refill requests.

ALTER TABLE recurring_prescription_plans
  ADD COLUMN IF NOT EXISTS last_reminder_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_reminder_due_date DATE;

COMMENT ON COLUMN recurring_prescription_plans.last_reminder_sent_at IS
  'UTC timestamp when the scheduling reminder sweep last emitted refill.reminder_due for this plan.';
COMMENT ON COLUMN recurring_prescription_plans.last_reminder_due_date IS
  'The nextRefillDueDate window (date) covered by the last sweep reminder; prevents duplicate reminders for the same depletion cycle.';
