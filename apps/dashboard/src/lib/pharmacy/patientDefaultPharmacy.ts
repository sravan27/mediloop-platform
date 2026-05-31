import { getAccessToken } from "@/lib/activeContext";
import {
  fetchPatientDefaultPharmacyApi,
  type PatientDefaultPharmacyApiRow,
} from "@/services/clinicalApi";
import {
  getMyPreferredPharmacy,
  type ApiPharmacyDirectoryEntry,
} from "@/services/prescriptionsApi";
import { supabase } from "@/lib/supabase";

export type PatientDefaultPharmacyCard = {
  id: string;
  name: string;
  address: string;
  hours: string;
  phone: string;
  email?: string;
  distance: string;
};

function mapApiPharmacyToCard(p: PatientDefaultPharmacyApiRow): PatientDefaultPharmacyCard {
  const cityLine = [p.postal_code, p.city].filter(Boolean).join(" ");
  const addressLine = [p.address, cityLine].filter(Boolean).join(", ");
  return {
    id: p.id,
    name: p.name,
    address: addressLine || p.address,
    hours: p.hours ?? "",
    phone: p.phone ?? "",
    email: p.email ?? undefined,
    distance: "—",
  };
}

function mapPreferredToCard(preferred: ApiPharmacyDirectoryEntry): PatientDefaultPharmacyCard {
  return {
    id: preferred.tenantId,
    name: preferred.displayName,
    address: "Mediloop pharmacy workspace",
    hours: "",
    phone: "",
    distance: "—",
  };
}

async function fetchLegacyUserPharmacyFromSupabase(
  userId: string,
): Promise<PatientDefaultPharmacyCard | null> {
  const { data: userPharmacy, error: userPharmacyError } = await supabase
    .from("user_pharmacies")
    .select("pharmacy_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (userPharmacyError) {
    console.error("Error fetching user pharmacy:", userPharmacyError);
    return null;
  }

  if (!userPharmacy?.pharmacy_id) return null;

  const { data: pharmacy, error: pharmacyError } = await supabase
    .from("pharmacies")
    .select("*")
    .eq("id", userPharmacy.pharmacy_id)
    .single();

  if (pharmacyError) {
    console.error("Error fetching pharmacy details:", pharmacyError);
    return null;
  }

  const ph = pharmacy as Record<string, unknown>;
  const cityLine = [ph.postal_code, ph.city].filter(Boolean).join(" ");
  const addressLine = [ph.address, cityLine].filter(Boolean).join(", ");
  return {
    id: String(ph.id),
    name: String(ph.name ?? ""),
    address: addressLine || String(ph.address ?? ""),
    hours: String(ph.hours ?? ""),
    phone: String(ph.phone ?? ""),
    email: ph.email != null ? String(ph.email) : undefined,
    distance: String(ph.distance ?? "—"),
  };
}

/**
 * Resolve the patient's default pharmacy for profile display.
 * Preferred tenant (finder + prescription routing) wins over legacy user_pharmacies.
 */
export async function fetchPatientDefaultPharmacyDisplay(
  userId: string,
): Promise<PatientDefaultPharmacyCard | null> {
  const token = getAccessToken();
  if (token) {
    try {
      const preferred = await getMyPreferredPharmacy();
      if (preferred) return mapPreferredToCard(preferred);
    } catch (error) {
      console.error("Error fetching preferred pharmacy:", error);
    }

    try {
      const legacy = await fetchPatientDefaultPharmacyApi();
      if (legacy) return mapApiPharmacyToCard(legacy);
    } catch (error) {
      console.error("Error fetching legacy default pharmacy:", error);
    }

    return null;
  }

  return fetchLegacyUserPharmacyFromSupabase(userId);
}
