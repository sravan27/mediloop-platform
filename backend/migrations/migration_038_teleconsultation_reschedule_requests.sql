-- Pending reschedule proposals for workspace-attributed teleconsultations.
-- Times on public.teleconsultations stay unchanged until the counterparty approves.

BEGIN;

CREATE TABLE IF NOT EXISTS public.teleconsultation_reschedule_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teleconsultation_id UUID NOT NULL REFERENCES public.teleconsultations(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,

  requested_by_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requested_by_role TEXT NOT NULL CHECK (requested_by_role IN ('patient', 'doctor')),

  old_start_time TIMESTAMPTZ NOT NULL,
  old_end_time TIMESTAMPTZ NOT NULL,
  requested_start_time TIMESTAMPTZ NOT NULL,
  requested_end_time TIMESTAMPTZ NOT NULL,

  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'denied', 'expired', 'cancelled')),
  reason TEXT,

  approved_by_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  denied_by_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  decision_reason TEXT NULL,
  decided_at TIMESTAMPTZ NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CHECK (requested_start_time < requested_end_time),
  CHECK (old_start_time < old_end_time)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_teleconsultation_reschedule_one_pending
  ON public.teleconsultation_reschedule_requests (teleconsultation_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_tc_reschedule_tenant_status
  ON public.teleconsultation_reschedule_requests (tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_tc_reschedule_tc
  ON public.teleconsultation_reschedule_requests (teleconsultation_id);

CREATE INDEX IF NOT EXISTS idx_tc_reschedule_requested_by_user_id
ON public.teleconsultation_reschedule_requests (requested_by_user_id);

COMMIT;
