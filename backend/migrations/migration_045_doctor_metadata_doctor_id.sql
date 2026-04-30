-- Align public.doctor_metadata with the Deno workspace API (doctor_id + workspace columns).
-- When migration_026 ran as CREATE IF NOT EXISTS against an older table, doctor_id may be missing.

BEGIN;

CREATE TABLE IF NOT EXISTS public.doctor_metadata (
  doctor_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  address TEXT,
  city TEXT,
  postal_code TEXT,
  logo_url TEXT,
  hours TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.doctor_metadata ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE public.doctor_metadata ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE public.doctor_metadata ADD COLUMN IF NOT EXISTS postal_code TEXT;
ALTER TABLE public.doctor_metadata ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE public.doctor_metadata ADD COLUMN IF NOT EXISTS hours TEXT;
ALTER TABLE public.doctor_metadata ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'doctor_metadata' AND column_name = 'user_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'doctor_metadata' AND column_name = 'doctor_id'
  ) THEN
    ALTER TABLE public.doctor_metadata RENAME COLUMN user_id TO doctor_id;
  END IF;
END $$;

ALTER TABLE public.doctor_metadata ADD COLUMN IF NOT EXISTS doctor_id UUID;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'doctor_metadata' AND column_name = 'id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'doctor_metadata' AND column_name = 'doctor_id'
  ) THEN
    EXECUTE $q$
      UPDATE public.doctor_metadata dm
      SET doctor_id = u.id
      FROM auth.users u
      WHERE dm.doctor_id IS NULL AND dm.id::text = u.id::text
    $q$;
  END IF;
END $$;

COMMIT;
