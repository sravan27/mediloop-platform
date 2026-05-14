-- Mediloop-hosted teleconsultation chat (HDS path: no third-party chat transport).
-- Messages are stored in Neon under the same clinical boundary as teleconsultations.

BEGIN;

CREATE TABLE IF NOT EXISTS public.teleconsultation_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teleconsultation_id UUID NOT NULL
    REFERENCES public.teleconsultations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT teleconsultation_chat_messages_body_nonempty
    CHECK (char_length(trim(body)) > 0 AND char_length(body) <= 8000)
);

CREATE INDEX IF NOT EXISTS idx_tc_chat_messages_consultation_created
  ON public.teleconsultation_chat_messages (teleconsultation_id, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_tc_chat_messages_sender
  ON public.teleconsultation_chat_messages (sender_id);

COMMENT ON TABLE public.teleconsultation_chat_messages IS
  'Doctor–patient chat for a teleconsultation; access enforced in API (JWT + workspace scope).';

COMMIT;
