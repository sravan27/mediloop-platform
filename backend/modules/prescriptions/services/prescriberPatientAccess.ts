/**
 * Prescriber ↔ patient relationship checks for prescribing workflows.
 * Scoped to accepted, workspace-attributed doctor_patient_connections.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";

export const PRESCRIBER_PATIENT_LOOKUP_ROLES = new Set([
  "doctor",
  "veterinarian",
  "dentist",
  "midwife",
  "cabinet_owner",
  "doctor_owner",
]);

export const DOCTOR_PATIENT_SEARCH_MIN_LENGTH = 2;
export const DOCTOR_PATIENT_SEARCH_MAX_RESULTS = 25;

export interface PrescriberPatientLookupRow {
  id: string;
  fullName: string;
  dateOfBirth: string | null;
  ageYears: number | null;
  patientReference: string | null;
  email: string | null;
}

export function isPrescriberPatientLookupRole(role: string): boolean {
  return PRESCRIBER_PATIENT_LOOKUP_ROLES.has((role || "").toLowerCase());
}

function computeAgeYears(dateOfBirth: string | null): number | null {
  if (!dateOfBirth) return null;
  const dob = new Date(`${dateOfBirth}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const monthDelta = today.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDelta < 0 ||
    (monthDelta === 0 && today.getUTCDate() < dob.getUTCDate())
  ) {
    age -= 1;
  }
  return age >= 0 && age <= 150 ? age : null;
}

function mapLookupRow(row: Record<string, unknown>): PrescriberPatientLookupRow {
  const dateOfBirth = row.date_of_birth
    ? String(row.date_of_birth).slice(0, 10)
    : null;
  return {
    id: String(row.id),
    fullName: (row.full_name as string | null)?.trim() || "Unknown patient",
    dateOfBirth,
    ageYears: computeAgeYears(dateOfBirth),
    patientReference: (row.cns_number as string | null)?.trim() || null,
    email: (row.email as string | null)?.trim() || null,
  };
}

const ACCESS_EXISTS_SQL = `
  SELECT 1
  FROM public.doctor_patient_connections c
  WHERE c.doctor_id = $1::uuid
    AND c.patient_id = $2::uuid
    AND c.professional_tenant_id = $3::uuid
    AND c.attribution_status = 'attributed'::public.clinical_attribution_status
    AND c.status = 'accepted'::connection_status
  LIMIT 1`;

/**
 * Returns true when the prescriber may prescribe for the patient in the
 * active professional workspace.
 */
export async function prescriberHasPatientAccess(
  prescriberUserId: string,
  patientId: string,
  tenantId: string,
): Promise<boolean> {
  const result = await postgresService.query(ACCESS_EXISTS_SQL, [
    prescriberUserId,
    patientId,
    tenantId,
  ]);
  return result.rows.length > 0;
}

/**
 * Search patients the prescriber may prescribe for (tenant-scoped).
 * Returns [] when search is shorter than {@link DOCTOR_PATIENT_SEARCH_MIN_LENGTH}.
 */
export async function searchPrescriberPatients(
  prescriberUserId: string,
  tenantId: string,
  search: string,
): Promise<PrescriberPatientLookupRow[]> {
  const term = search.trim();
  if (term.length < DOCTOR_PATIENT_SEARCH_MIN_LENGTH) {
    return [];
  }

  const pattern = `%${term.toLowerCase()}%`;
  const result = await postgresService.query(
    `SELECT u.id::text AS id,
            u.full_name,
            u.date_of_birth,
            u.cns_number,
            u.email
     FROM auth.users u
     INNER JOIN public.doctor_patient_connections c
       ON c.patient_id = u.id
     WHERE c.doctor_id = $1::uuid
       AND c.professional_tenant_id = $2::uuid
       AND c.attribution_status = 'attributed'::public.clinical_attribution_status
       AND c.status = 'accepted'::connection_status
       AND (
         LOWER(COALESCE(u.full_name, '')) LIKE $3
         OR LOWER(COALESCE(u.email, '')) LIKE $3
         OR LOWER(COALESCE(u.cns_number, '')) LIKE $3
       )
     ORDER BY u.full_name ASC NULLS LAST, u.created_at DESC
     LIMIT $4`,
    [
      prescriberUserId,
      tenantId,
      pattern,
      DOCTOR_PATIENT_SEARCH_MAX_RESULTS,
    ],
  );

  return result.rows.map((row) =>
    mapLookupRow(row as Record<string, unknown>)
  );
}
