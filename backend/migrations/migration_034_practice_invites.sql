-- Patient-initiated invites for practices listed externally (e.g. Overpass/OSM)
-- so GPs can sign up via a tracked link.

BEGIN;

CREATE TABLE IF NOT EXISTS public.practice_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  invite_token TEXT NOT NULL UNIQUE,
  listing_source TEXT NOT NULL DEFAULT 'overpass',
  listing_external_id TEXT NOT NULL,
  practice_name TEXT NOT NULL,
  practice_address TEXT,
  practice_city TEXT,
  practice_phone TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  patient_message TEXT,
  email_sent BOOLEAN NOT NULL DEFAULT false,
  email_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_practice_invites_patient_created
  ON public.practice_invites (patient_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_practice_invites_token ON public.practice_invites (invite_token);

COMMENT ON TABLE public.practice_invites IS
  'Directory invite flow: patient invites an unregistered practice to sign up on Mediloop.';

COMMIT;
