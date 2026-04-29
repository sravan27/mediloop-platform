-- Patient may connect to many doctors; exactly one accepted link may be flagged as primary GP.

BEGIN;

ALTER TABLE public.doctor_patient_connections
  ADD COLUMN IF NOT EXISTS is_primary_gp BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.doctor_patient_connections.is_primary_gp IS
  'Patient-designated GP among accepted doctor connections (at most one per patient).';

CREATE UNIQUE INDEX IF NOT EXISTS idx_dpc_one_primary_gp_per_patient
  ON public.doctor_patient_connections (patient_id)
  WHERE is_primary_gp = true AND status = 'accepted'::connection_status;

COMMIT;
