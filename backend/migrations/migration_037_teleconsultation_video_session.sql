-- Actual video session timestamps for teleconsultations (join / leave from Mediloop Jitsi UI).

BEGIN;

ALTER TABLE public.teleconsultations
  ADD COLUMN IF NOT EXISTS video_session_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS video_session_ended_at TIMESTAMPTZ;

COMMENT ON COLUMN public.teleconsultations.video_session_started_at IS
  'First time a participant joined the Jitsi room from Mediloop (COALESCE first write).';
COMMENT ON COLUMN public.teleconsultations.video_session_ended_at IS
  'When the scheduled session ended or the conference closed (last update wins).';

COMMIT;
