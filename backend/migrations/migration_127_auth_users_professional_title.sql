-- Professional title for medical staff (doctor, pharmacist) shown on prescriptions.

ALTER TABLE auth.users
  ADD COLUMN IF NOT EXISTS professional_title TEXT;

COMMENT ON COLUMN auth.users.professional_title IS
  'Optional honorific for medical professionals (dr, prof, prof_dr, …). Set in profile personal info.';
