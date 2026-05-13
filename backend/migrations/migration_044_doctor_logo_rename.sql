-- Doctor cabinet image: rename stamp → logo (auth.users R2 key + optional public.profiles URL).

-- Re-runnable rename: handle four cases without losing data.
--   1. Only doctor_stamp_r2_key exists → rename it.
--   2. Both columns exist → migration was partially applied previously.
--      Backfill any non-null stamp values into logo, then drop stamp.
--   3. Only doctor_logo_r2_key exists → already migrated, no-op.
--   4. Neither exists → table predates the column, no-op.
DO $$
DECLARE
  stamp_exists BOOLEAN;
  logo_exists  BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'auth' AND table_name = 'users'
      AND column_name = 'doctor_stamp_r2_key'
  ) INTO stamp_exists;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'auth' AND table_name = 'users'
      AND column_name = 'doctor_logo_r2_key'
  ) INTO logo_exists;

  IF stamp_exists AND NOT logo_exists THEN
    ALTER TABLE auth.users RENAME COLUMN doctor_stamp_r2_key TO doctor_logo_r2_key;
  ELSIF stamp_exists AND logo_exists THEN
    -- Both present: prefer the logo value; only copy stamp where logo is NULL.
    EXECUTE 'UPDATE auth.users
                SET doctor_logo_r2_key = doctor_stamp_r2_key
              WHERE doctor_logo_r2_key IS NULL
                AND doctor_stamp_r2_key IS NOT NULL';
    ALTER TABLE auth.users DROP COLUMN doctor_stamp_r2_key;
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
