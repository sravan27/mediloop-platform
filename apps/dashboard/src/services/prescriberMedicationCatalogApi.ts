import { buildAuthHeaders } from "@/lib/activeContext";
import type {
  PharmacyMedicationCatalogItem,
  PharmacyMedicationCatalogSearchParams,
} from "@/services/pharmacyMedicationCatalogApi";

const API_BASE = import.meta.env.VITE_API_URL ?? "";

export type PrescriberMedicationCatalogSearchParams =
  Pick<
    PharmacyMedicationCatalogSearchParams,
    "search" | "country" | "limit" | "offset" | "sortBy" | "sortDir"
  >;

export async function searchPrescriberMedicationCatalog(
  params: PrescriberMedicationCatalogSearchParams,
): Promise<{ items: PharmacyMedicationCatalogItem[]; total: number }> {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.country) qs.set("country", params.country);
  if (params.limit != null) qs.set("limit", String(params.limit));
  if (params.offset != null) qs.set("offset", String(params.offset));
  if (params.sortBy) qs.set("sortBy", params.sortBy);
  if (params.sortDir) qs.set("sortDir", params.sortDir);

  const res = await fetch(
    `${API_BASE}/api/prescriptions/medication-catalog?${qs.toString()}`,
    { headers: buildAuthHeaders() },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      (err as { error?: string }).error ??
        `Medication catalog search failed (${res.status})`,
    );
  }
  const body = (await res.json()) as {
    items?: PharmacyMedicationCatalogItem[];
    total?: number;
  };
  return { items: body.items ?? [], total: body.total ?? 0 };
}
