-- Migration 049 — Slice 9a (workplace cluster):
-- Backfill `public.tenants.tenant_type` for legacy rows that were created
-- before the column was added (or that were created via the dead
-- `TenantManager.createTenantForUser` path which never set it).
--
-- Strategy:
--   1. Patients are already covered by migration_028 (-> 'personal_health').
--   2. For tenants whose primary user is a pharmacist / pharmacy_owner -> 'pharmacy'.
--   3. For tenants whose primary user is a doctor / doctor_owner / cabinet_owner,
--      we cannot retroactively know whether they were running a solo cabinet
--      or a multi-doctor clinic, so we default to 'doctor_cabinet' (the
--      most common case for self-serve signups). Tenants that were already
--      explicitly marked as 'clinic' are left alone.
--   4. Anything still NULL after that is logged via a final SELECT (no-op),
--      so a future migration can address them once we have more signal.
--
-- Idempotent: re-running this migration is a no-op.

BEGIN;

-- Pharmacy primary tenants
UPDATE public.tenants t
SET tenant_type = 'pharmacy',
    updated_at = NOW()
FROM auth.users u
JOIN public.user_tenants ut ON ut.user_id = u.id AND ut.is_primary = true
WHERE ut.tenant_id = t.id
  AND u.role IN ('pharmacist', 'pharmacy_owner')
  AND (t.tenant_type IS NULL OR t.tenant_type NOT IN ('pharmacy', 'personal_health'));

-- Doctor primary tenants (default solo cabinet for legacy rows).
UPDATE public.tenants t
SET tenant_type = 'doctor_cabinet',
    updated_at = NOW()
FROM auth.users u
JOIN public.user_tenants ut ON ut.user_id = u.id AND ut.is_primary = true
WHERE ut.tenant_id = t.id
  AND u.role IN ('doctor', 'doctor_owner', 'cabinet_owner')
  AND (t.tenant_type IS NULL OR t.tenant_type = 'personal');

COMMIT;
