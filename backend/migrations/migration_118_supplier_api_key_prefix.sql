-- Migration 118: Supplier API key metadata hardening (masked display prefix).
--
-- Stores non-sensitive display prefix for key rotation UX; raw key remains write-only.

BEGIN;

ALTER TABLE supplier_api_keys
  ADD COLUMN IF NOT EXISTS key_prefix TEXT NULL;

UPDATE supplier_api_keys
SET key_prefix = COALESCE(key_prefix, 'mlsup_')
WHERE key_prefix IS NULL;

COMMENT ON COLUMN supplier_api_keys.key_prefix IS
  'Non-sensitive key display prefix (e.g., mlsup_ab12...) used for masked UI display.';

COMMIT;

