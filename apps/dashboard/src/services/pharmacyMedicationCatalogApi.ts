import { buildAuthHeaders } from "@/lib/activeContext";

const API_BASE = import.meta.env.VITE_API_URL ?? "";

export type MedicationCatalogSortKey = "name" | "substance" | "code";
export type MedicationCatalogSegment = "pharmacy" | "parapharmacy";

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
  isOtc: boolean;
  isParapharmacy: boolean;
  isMarketplaceEligible: boolean;
  marketplaceBlockReason: string | null;
  marketingAuthorizationStatus: string | null;
  country: string | null;
  language: string | null;
};

export type MedicationCatalogSubcategory =
  | "prescription_medications"
  | "allergy_relief"
  | "chronic_care"
  | "specialty_medications"
  | "skincare"
  | "vitamins_supplements"
  | "baby_care"
  | "first_aid";

export type MedicationCatalogSubcategoryCounts = Partial<
  Record<MedicationCatalogSubcategory, number>
>;

export type MedicationCatalogSegmentFacets = {
  total: number;
  subcategories: MedicationCatalogSubcategoryCounts;
};

export type MedicationCatalogFacets = {
  total: number;
  pharmacy: number;
  parapharmacy: number;
  marketplaceEligible: number;
  segments: Record<MedicationCatalogSegment, MedicationCatalogSegmentFacets>;
};

export type PharmacyMedicationCatalogFilterParams = {
  search?: string;
  catalogSegment?: MedicationCatalogSegment;
  catalogSubcategory?: MedicationCatalogSubcategory;
  sourceSystem?: string;
  country?: string;
  dosageForm?: string;
  atcCode?: string;
};

export type PharmacyMedicationCatalogSearchParams =
  PharmacyMedicationCatalogFilterParams & {
    sortBy?: MedicationCatalogSortKey;
    sortDir?: "asc" | "desc";
    limit?: number;
    offset?: number;
  };

function appendCatalogFilterParams(
  qs: URLSearchParams,
  params: PharmacyMedicationCatalogFilterParams,
) {
  if (params.search) qs.set("search", params.search);
  if (params.catalogSegment) qs.set("catalogSegment", params.catalogSegment);
  if (params.catalogSubcategory) {
    qs.set("catalogSubcategory", params.catalogSubcategory);
  }
  if (params.sourceSystem) qs.set("sourceSystem", params.sourceSystem);
  if (params.country) qs.set("country", params.country);
  if (params.dosageForm) qs.set("dosageForm", params.dosageForm);
  if (params.atcCode) qs.set("atcCode", params.atcCode);
}

export async function fetchPharmacyMedicationCatalogFacets(
  params: PharmacyMedicationCatalogFilterParams,
): Promise<MedicationCatalogFacets> {
  const qs = new URLSearchParams();
  appendCatalogFilterParams(qs, params);

  const res = await fetch(
    `${API_BASE}/api/pharmacy/medication-catalog/facets?${qs.toString()}`,
    { headers: buildAuthHeaders() },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      (err as { error?: string }).error ??
        `Catalog facets failed (${res.status})`,
    );
  }
  return (await res.json()) as MedicationCatalogFacets;
}

export async function searchPharmacyMedicationCatalog(
  params: PharmacyMedicationCatalogSearchParams,
): Promise<{ items: PharmacyMedicationCatalogItem[]; total: number }> {
  const qs = new URLSearchParams();
  appendCatalogFilterParams(qs, params);
  if (params.sortBy) qs.set("sortBy", params.sortBy);
  if (params.sortDir) qs.set("sortDir", params.sortDir);
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.offset !== undefined) qs.set("offset", String(params.offset));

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

export async function getPharmacyMedicationCatalogItem(
  medicationCatalogId: string,
): Promise<PharmacyMedicationCatalogItem> {
  const res = await fetch(
    `${API_BASE}/api/pharmacy/medication-catalog/${encodeURIComponent(medicationCatalogId)}`,
    { headers: buildAuthHeaders() },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      (err as { error?: string }).error ??
        `Catalog item lookup failed (${res.status})`,
    );
  }
  return (await res.json()) as PharmacyMedicationCatalogItem;
}
