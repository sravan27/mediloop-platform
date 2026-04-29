-- Optional practice / cabinet address for in-person visit directions (patient app).
-- Populated per professional tenant (e.g. clinic workspace).

BEGIN;

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS visit_address_line TEXT,
  ADD COLUMN IF NOT EXISTS visit_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS visit_lng DOUBLE PRECISION;

COMMENT ON COLUMN public.tenants.visit_address_line IS
  'Single-line practice address for maps (street, postal code, city, country).';
COMMENT ON COLUMN public.tenants.visit_lat IS 'Optional WGS84 latitude for static maps / links.';
COMMENT ON COLUMN public.tenants.visit_lng IS 'Optional WGS84 longitude for static maps / links.';

COMMIT;
