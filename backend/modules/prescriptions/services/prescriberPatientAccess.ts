/**
 * Prescriber ↔ patient relationship checks for prescribing workflows.
 * Scoped to accepted, workspace-attributed doctor_patient_connections.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { normalizeSupportedCountryCode } from "./jurisdictionHints.ts";

export const PRESCRIBER_PATIENT_LOOKUP_ROLES = new Set([
  "doctor",
  "veterinarian",
  "dentist",
  "midwife",
  "cabinet_owner",
  "doctor_owner",
]);

/** Minimum length when `search` is non-empty (empty = default panel list). */
export const DOCTOR_PATIENT_SEARCH_MIN_LENGTH = 2;
export const DOCTOR_PATIENT_SEARCH_MAX_RESULTS = 25;

export interface PrescriberPatientLookupRow {
  id: string;
  fullName: string;
  dateOfBirth: string | null;
  ageYears: number | null;
  patientReference: string | null;
  email: string | null;
  /** LU when patient has a CNS number (Luxembourg healthcare id). */
  healthcareCountryCode: string | null;
  /** Normalized FR/LU from default saved address, when available. */
  addressCountryCode: string | null;
  /** Most recent prescription country for this patient in this workspace. */
  lastPrescriptionCountryCode: string | null;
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
  const cns = (row.cns_number as string | null)?.trim() || null;
  const healthcareCountryCode = cns ? "LU" : null;
  const addressCountryCode = normalizeSupportedCountryCode(
    row.address_country as string | null,
  );
  const lastPrescriptionCountryCode = normalizeSupportedCountryCode(
    row.last_prescription_country as string | null,
  );

  return {
    id: String(row.id),
    fullName: (row.full_name as string | null)?.trim() || "Unknown patient",
    dateOfBirth,
    ageYears: computeAgeYears(dateOfBirth),
    patientReference: cns,
    email: (row.email as string | null)?.trim() || null,
    healthcareCountryCode,
    addressCountryCode,
    lastPrescriptionCountryCode,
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

const LIST_PATIENTS_BASE_SQL = `
  SELECT u.id::text AS id,
         u.full_name,
         u.date_of_birth,
         u.cns_number,
         u.email,
         addr.address_country,
         last_rx.last_prescription_country,
         GREATEST(
           c.updated_at,
           COALESCE(last_rx.last_rx_at, TIMESTAMPTZ '1970-01-01'),
           COALESCE(tc.last_tc_at, TIMESTAMPTZ '1970-01-01'),
           COALESCE(dm.last_msg_at, TIMESTAMPTZ '1970-01-01')
         ) AS last_interaction_at
  FROM auth.users u
  INNER JOIN public.doctor_patient_connections c
    ON c.patient_id = u.id
  LEFT JOIN LATERAL (
    SELECT a.country AS address_country
      FROM public.addresses a
     WHERE a.user_id = u.id
     ORDER BY a.is_default DESC, a.updated_at DESC NULLS LAST
     LIMIT 1
  ) addr ON TRUE
  LEFT JOIN LATERAL (
    SELECT p.country_code AS last_prescription_country,
           p.created_at AS last_rx_at
      FROM prescriptions p
     WHERE p.patient_id = u.id
       AND p.prescriber_user_id = $1::uuid
       AND p.professional_tenant_id = $2::uuid
     ORDER BY p.created_at DESC
     LIMIT 1
  ) last_rx ON TRUE
  LEFT JOIN LATERAL (
    SELECT MAX(t.updated_at) AS last_tc_at
    FROM public.teleconsultations t
    WHERE t.patient_id = u.id
      AND t.doctor_id = $1::uuid
      AND t.professional_tenant_id = $2::uuid
  ) tc ON TRUE
  LEFT JOIN LATERAL (
    SELECT MAX(conv.last_message_at) AS last_msg_at
    FROM public.clinical_conversations conv
    WHERE conv.patient_user_id = u.id
      AND conv.professional_user_id = $1::uuid
      AND conv.tenant_id = $2::uuid
      AND conv.context = 'doctor_patient'::public.clinical_conversation_context
  ) dm ON TRUE
  WHERE c.doctor_id = $1::uuid
    AND c.professional_tenant_id = $2::uuid
    AND c.attribution_status = 'attributed'::public.clinical_attribution_status
    AND c.status = 'accepted'::connection_status`;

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
 * Lists patients the prescriber may prescribe for (tenant-scoped).
 * When `search` is empty, returns the default first page (recent interaction,
 * then name). When `search` has 2+ characters, filters the same authorized set.
 */
export async function listPrescriberPatients(
  prescriberUserId: string,
  tenantId: string,
  search: string,
): Promise<PrescriberPatientLookupRow[]> {
  const term = search.trim();
  const params: unknown[] = [prescriberUserId, tenantId];
  let filterSql = "";

  if (term.length >= DOCTOR_PATIENT_SEARCH_MIN_LENGTH) {
    params.push(`%${term.toLowerCase()}%`);
    const idx = params.length;
    filterSql = `
      AND (
        LOWER(COALESCE(u.full_name, '')) LIKE $${idx}
        OR LOWER(COALESCE(u.email, '')) LIKE $${idx}
        OR LOWER(COALESCE(u.cns_number, '')) LIKE $${idx}
      )`;
  }

  params.push(DOCTOR_PATIENT_SEARCH_MAX_RESULTS);
  const limitIdx = params.length;

  const result = await postgresService.query(
    `${LIST_PATIENTS_BASE_SQL}
     ${filterSql}
     ORDER BY last_interaction_at DESC, u.full_name ASC NULLS LAST
     LIMIT $${limitIdx}`,
    params,
  );

  return result.rows.map((row) =>
    mapLookupRow(row as Record<string, unknown>)
  );
}

/** @deprecated Use {@link listPrescriberPatients} */
export async function searchPrescriberPatients(
  prescriberUserId: string,
  tenantId: string,
  search: string,
): Promise<PrescriberPatientLookupRow[]> {
  return await listPrescriberPatients(prescriberUserId, tenantId, search);
}
