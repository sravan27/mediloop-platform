import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";

export type SupplierVisibilityLabel = "sponsored" | "featured" | "promoted" | null;

export type SupplierDiscoverItem = {
  supplierId: string;
  companyName: string;
  legalName: string;
  tradingName: string | null;
  logoUrl: string | null;
  categories: string[];
  country: string;
  region: string | null;
  deliveryCapabilities: string[];
  fulfilmentIndicators: string[];
  marketplaceParticipation: boolean;
  otcCatalogAvailable: boolean;
  featured: boolean;
  visibility: {
    sponsoredLabel: SupplierVisibilityLabel;
    labels: string[];
    campaignId: string | null;
  };
  positioning: {
    positioningScore: number;
    baseScore: number;
    sponsoredLabel: SupplierVisibilityLabel;
    campaignId: string | null;
    labels: string[];
  } | null;
  contactEmail: string;
  orderingAvailable: false;
};

export type SupplierDiscoverResponse = {
  sortMode: "legacy" | "positioning";
  shadowMode: boolean;
  applyMode: boolean;
  suppliers: SupplierDiscoverItem[];
  featuredSuppliers: SupplierDiscoverItem[];
  categories: string[];
};

export type SupplierDiscoverFilters = {
  searchQuery?: string;
  category?: string;
  country?: string;
  featuredOnly?: boolean;
  marketplaceEnabled?: boolean;
  expressDelivery?: boolean;
  otcOnly?: boolean;
};

export function visibilityLabelDisplay(
  label: SupplierVisibilityLabel,
): string | null {
  if (label === "sponsored") return "Sponsored";
  if (label === "featured") return "Featured";
  if (label === "promoted") return "Promoted";
  return null;
}

export async function fetchSupplierDiscover(
  filters: SupplierDiscoverFilters = {},
  options: { debugPositioning?: boolean } = {},
): Promise<SupplierDiscoverResponse> {
  const params = new URLSearchParams();
  if (filters.searchQuery) params.set("searchQuery", filters.searchQuery);
  if (filters.category) params.set("category", filters.category);
  if (filters.country) params.set("country", filters.country);
  if (filters.featuredOnly) params.set("featuredOnly", "true");
  if (filters.marketplaceEnabled) params.set("marketplaceEnabled", "true");
  if (filters.expressDelivery) params.set("expressDelivery", "true");
  if (filters.otcOnly) params.set("otcOnly", "true");
  if (options.debugPositioning) params.set("debugPositioning", "true");

  const res = await fetch(
    `${MEDILOOP_API_BASE}/api/suppliers/discover?${params.toString()}`,
    { headers: buildAuthHeaders() },
  );

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      (body as { error?: string }).error ?? `Supplier discover failed (${res.status})`,
    );
  }

  return res.json() as Promise<SupplierDiscoverResponse>;
}
