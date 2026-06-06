-- ===========================================================================
-- migration_154_next_of_kin.sql
-- Emergency contacts for patients and professionals (GET/POST/PATCH/DELETE
-- /api/clinical/patient/next-of-kin). Table existed in legacy Supabase but
-- was never added to backend Neon migrations.
-- ===========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.next_of_kin (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  relation TEXT NOT NULL CHECK (
    relation IN ('parent', 'child', 'spouse', 'sibling', 'friend', 'other')
  ),
  street TEXT NOT NULL,
  city TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_next_of_kin_user_id ON public.next_of_kin (user_id);

COMMIT;
