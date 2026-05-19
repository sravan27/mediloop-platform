-- Accent-insensitive pharmacy medication databank search (French labels).

BEGIN;

CREATE EXTENSION IF NOT EXISTS unaccent;

COMMENT ON EXTENSION unaccent IS
  'Used by pharmacy medication catalog ILIKE search (paracetamol matches paracétamol).';

COMMIT;
