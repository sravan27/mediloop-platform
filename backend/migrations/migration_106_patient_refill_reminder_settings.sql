-- Patient refill reminder sweep settings (channels/quiet hours live in notification_preferences).

CREATE TABLE IF NOT EXISTS public.patient_refill_reminder_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  reminder_lead_days INT NOT NULL DEFAULT 5
    CHECK (reminder_lead_days >= 0 AND reminder_lead_days <= 60),
  allow_manual_review_reminders BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.patient_refill_reminder_settings IS
  'Per-patient refill scheduling sweep options. Channel toggles and quiet hours use notification_preferences (category=refill).';

COMMENT ON COLUMN public.patient_refill_reminder_settings.reminder_lead_days IS
  'Days before estimated refill due date when scheduling sweep may emit refill.reminder_due.';

COMMENT ON COLUMN public.patient_refill_reminder_settings.allow_manual_review_reminders IS
  'When true, plans with manual_review scheduling may receive automated reminders.';
