/**
 * Public Neon-backed endpoints (no Supabase) — doctor directory, map token relay.
 */

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

export type NeonDoctorDirectoryRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
  postal_code: string | null;
  hours: string | null;
  logo_url: string | null;
  license_number: string | null;
};

/** Registered doctors from Neon (auth.users + doctor_metadata). */
export async function fetchDoctorDirectoryNeon(): Promise<
  NeonDoctorDirectoryRow[]
> {
  try {
    const res = await fetch(`${API_BASE}/api/public/doctor-directory`);
    if (!res.ok) {
      console.warn("[publicDiscoverApi] doctor-directory HTTP", res.status);
      return [];
    }
    const data = (await res.json()) as { doctors?: NeonDoctorDirectoryRow[] };
    return Array.isArray(data.doctors) ? data.doctors : [];
  } catch (e) {
    console.warn("[publicDiscoverApi] doctor-directory fetch failed:", e);
    return [];
  }
}
