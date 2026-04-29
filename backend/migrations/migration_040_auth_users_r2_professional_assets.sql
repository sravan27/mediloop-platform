-- R2 object keys for doctor/pharmacist stamp + signature (images stored in Cloudflare R2).
-- Profile API returns time-limited signed GET URLs; keys stay in auth.users.
BEGIN;

ALTER TABLE auth.users
  ADD COLUMN IF NOT EXISTS doctor_stamp_r2_key TEXT,
  ADD COLUMN IF NOT EXISTS doctor_signature_r2_key TEXT,
  ADD COLUMN IF NOT EXISTS pharmacist_stamp_r2_key TEXT,
  ADD COLUMN IF NOT EXISTS pharmacist_signature_r2_key TEXT;

COMMENT ON COLUMN auth.users.doctor_stamp_r2_key IS 'R2 object key for doctor stamp image';
COMMENT ON COLUMN auth.users.doctor_signature_r2_key IS 'R2 object key for doctor signature image';
COMMENT ON COLUMN auth.users.pharmacist_stamp_r2_key IS 'R2 object key for pharmacist stamp image';
COMMENT ON COLUMN auth.users.pharmacist_signature_r2_key IS 'R2 object key for pharmacist signature image';

COMMIT;
