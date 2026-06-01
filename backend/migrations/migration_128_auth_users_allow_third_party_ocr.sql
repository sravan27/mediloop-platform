-- Patient OCR privacy preference for third-party providers (Vision/Document AI).

ALTER TABLE auth.users
  ADD COLUMN IF NOT EXISTS allow_third_party_ocr BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN auth.users.allow_third_party_ocr IS
  'If false, patient-uploaded prescription OCR must skip third-party providers and use manual doctor-email flow.';
