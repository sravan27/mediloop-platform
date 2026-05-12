-- Migration 050 — Slice 9c (workplace cluster):
-- Tag every doctor_availability row with the tenant (workplace) it belongs to.
--
-- Today doctor_availability is keyed only by doctor_id, which means a doctor
-- working at multiple workplaces can't express different shifts per place
-- and we have no way to detect cross-workplace conflicts. Adding
-- `tenant_id UUID NULL` lets:
--   - the workspace switcher edit shifts per workplace,
--   - the cross-tenant conflict guard (`assertNoCrossTenantConflict`) refuse
--     overlapping slots regardless of which workplace they belong to.
--
-- The column is intentionally nullable so existing rows keep working — they
-- are interpreted as "applies to my primary workplace" by the guard until a
-- follow-up backfill assigns them. New writes always pass tenant_id.

BEGIN;

ALTER TABLE public.doctor_availability
  ADD COLUMN IF NOT EXISTS tenant_id UUID NULL
    REFERENCES public.tenants(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS doctor_availability_tenant_id_idx
  ON public.doctor_availability (tenant_id);

CREATE INDEX IF NOT EXISTS doctor_availability_doctor_tenant_idx
  ON public.doctor_availability (doctor_id, tenant_id);

COMMIT;
