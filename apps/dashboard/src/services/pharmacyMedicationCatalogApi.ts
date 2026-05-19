import { buildAuthHeaders } from "@/lib/activeContext";

const API_BASE = import.meta.env.VITE_API_URL ?? "";

export type PharmacyMedicationCatalogItem = {
  medicationCatalogId: string;
  code: string;
  codeSystem: string;
  sourceSystem: string | null;
  normalizedDisplayName: string;
  brandName: string | null;
  genericName: string | null;
  activeSubstance: string | null;
  strength: string | null;
  dosageForm: string | null;
  routeOfAdministration: string | null;
  packageUnitCount: number | null;
  packageUnitType: string | null;
  atcCode: string | null;
  prescriptionRequired: boolean;
  securedPrescriptionRequired: boolean;
  controlledSubstanceFlag: boolean;
  marketingAuthorizationStatus: string | null;
  country: string | null;
  language: string | null;
};

export async function searchPharmacyMedicationCatalog(params: {
  search?: string;
  sourceSystem?: string;
  prescriptionRequired?: boolean;
  limit?: number;
}): Promise<{ items: PharmacyMedicationCatalogItem[]; total: number }> {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.sourceSystem) qs.set("sourceSystem", params.sourceSystem);
  if (params.prescriptionRequired !== undefined) {
    qs.set("prescriptionRequired", String(params.prescriptionRequired));
  }
  if (params.limit) qs.set("limit", String(params.limit));

  const res = await fetch(
    `${API_BASE}/api/pharmacy/medication-catalog?${qs.toString()}`,
    { headers: buildAuthHeaders() },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      (err as { error?: string }).error ?? `Catalog search failed (${res.status})`,
    );
  }
  return (await res.json()) as {
    items: PharmacyMedicationCatalogItem[];
    total: number;
  };
}
