-- Slice 7b: patient profile fields + CNS card URLs on auth.users (Neon).
-- Session profile is served from auth.users; tenant public.profiles is not required.

ALTER TABLE auth.users
  ADD COLUMN IF NOT EXISTS date_of_birth DATE;

ALTER TABLE auth.users
  ADD COLUMN IF NOT EXISTS cns_number TEXT;

ALTER TABLE auth.users
  ADD COLUMN IF NOT EXISTS cns_card_front_url TEXT;

ALTER TABLE auth.users
  ADD COLUMN IF NOT EXISTS cns_card_back_url TEXT;

COMMENT ON COLUMN auth.users.date_of_birth IS 'Optional DOB for patient profile (Slice 7b)';
COMMENT ON COLUMN auth.users.cns_number IS 'Luxembourg CNS card number when captured';
COMMENT ON COLUMN auth.users.cns_card_front_url IS 'Stored image URL for CNS card front (demo or future R2)';
COMMENT ON COLUMN auth.users.cns_card_back_url IS 'Stored image URL for CNS card back';
