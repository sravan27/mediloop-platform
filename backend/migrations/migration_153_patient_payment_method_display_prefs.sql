-- ===========================================================================
-- migration_153_patient_payment_method_display_prefs.sql
-- Patient card nickname + light/dark wallet display theme (display only).
-- ===========================================================================

BEGIN;

ALTER TABLE public.patient_payment_methods
  ADD COLUMN IF NOT EXISTS nickname TEXT NULL,
  ADD COLUMN IF NOT EXISTS card_theme TEXT NOT NULL DEFAULT 'dark';

ALTER TABLE public.patient_payment_methods
  DROP CONSTRAINT IF EXISTS patient_payment_methods_card_theme_check;

ALTER TABLE public.patient_payment_methods
  ADD CONSTRAINT patient_payment_methods_card_theme_check
  CHECK (card_theme IN ('dark', 'light'));

COMMENT ON COLUMN public.patient_payment_methods.nickname IS
  'Optional patient label, e.g. Personal Card or Business Card.';
COMMENT ON COLUMN public.patient_payment_methods.card_theme IS
  'Wallet card visual theme: dark (default) or light.';

COMMIT;
