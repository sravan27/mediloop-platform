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
export type NeonPharmacyDirectoryRow = {
  id: string;
  display_name: string | null;
  address: string | null;
  city: string | null;
  postal_code: string | null;
  phone: string | null;
  hours: string | null;
  email: string | null;
  visit_lat: number | string | null;
  visit_lng: number | string | null;
};

/** Registered pharmacies from Neon (public.tenants where tenant_type = pharmacy). */
export async function fetchPharmacyDirectoryNeon(): Promise<
  NeonPharmacyDirectoryRow[]
> {
  try {
    const res = await fetch(`${API_BASE}/api/public/pharmacy-directory`);
    if (!res.ok) {
      console.warn("[publicDiscoverApi] pharmacy-directory HTTP", res.status);
      return [];
    }
    const data = (await res.json()) as { pharmacies?: NeonPharmacyDirectoryRow[] };
    return Array.isArray(data.pharmacies) ? data.pharmacies : [];
  } catch (e) {
    console.warn("[publicDiscoverApi] pharmacy-directory fetch failed:", e);
    return [];
  }
}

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
