-- Colleague recipient + author specialty for referral letter HTML template.
BEGIN;

ALTER TABLE public.referral_letters
  ADD COLUMN IF NOT EXISTS recipient_doctor_name TEXT,
  ADD COLUMN IF NOT EXISTS recipient_specialty TEXT,
  ADD COLUMN IF NOT EXISTS author_specialty TEXT;

COMMENT ON COLUMN public.referral_letters.recipient_doctor_name IS
  'Colleague the letter is addressed to (name).';
COMMENT ON COLUMN public.referral_letters.recipient_specialty IS
  'Colleague specialty, e.g. Cardiology.';

COMMIT;
