-- R2 object key for user profile avatar (all roles). API returns presigned URL as avatar_url.
BEGIN;

ALTER TABLE auth.users
  ADD COLUMN IF NOT EXISTS avatar_r2_key TEXT;

COMMENT ON COLUMN auth.users.avatar_r2_key IS 'R2 object key for profile photo';

COMMIT;
