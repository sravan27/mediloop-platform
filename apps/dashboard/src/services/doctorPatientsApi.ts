/**
 * GET /api/doctor/patients?search= — prescriber patient lookup (tenant-scoped).
 * Empty search returns the default authorized panel page (max 25).
 */

import { buildAuthHeaders } from "@/lib/activeContext";

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

async function authHeaders(): Promise<HeadersInit> {
  return buildAuthHeaders({ "Content-Type": "application/json" });
}

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json().catch(() => ({}))) as T;
}

async function requireOk<T extends { error?: string }>(
  res: Response,
  data: T,
): Promise<T> {
  if (!res.ok) {
    throw new Error(data.error || res.statusText);
  }
  return data;
}

export interface DoctorPatientLookupRow {
  id: string;
  fullName: string;
  dateOfBirth: string | null;
  ageYears: number | null;
  patientReference: string | null;
  email: string | null;
  healthcareCountryCode: string | null;
  addressCountryCode: string | null;
  lastPrescriptionCountryCode: string | null;
}

export async function searchDoctorPatientsApi(
  search = "",
): Promise<DoctorPatientLookupRow[]> {
  const url = new URL(`${API_BASE}/api/doctor/patients`);
  const term = search.trim();
  if (term.length > 0) {
    url.searchParams.set("search", term);
  }

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: await authHeaders(),
  });
  const data = await parseJson<{ patients?: DoctorPatientLookupRow[]; error?: string }>(
    res,
  );
  await requireOk(res, data as { error?: string });
  return data.patients ?? [];
}
