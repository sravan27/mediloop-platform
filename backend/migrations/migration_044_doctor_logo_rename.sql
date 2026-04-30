-- Doctor cabinet image: rename stamp → logo (auth.users R2 key + optional public.profiles URL).

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'auth' AND table_name = 'users' AND column_name = 'doctor_stamp_r2_key'
  ) THEN
    ALTER TABLE auth.users RENAME COLUMN doctor_stamp_r2_key TO doctor_logo_r2_key;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'auth' AND table_name = 'users' AND column_name = 'doctor_logo_r2_key'
  ) THEN
    EXECUTE $c$COMMENT ON COLUMN auth.users.doctor_logo_r2_key IS 'S3-compatible object key (R2/MinIO) for doctor practice logo / cabinet image'$c$;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'doctor_stamp_url'
  ) THEN
    ALTER TABLE public.profiles RENAME COLUMN doctor_stamp_url TO doctor_logo_url;
  END IF;
END $$;
