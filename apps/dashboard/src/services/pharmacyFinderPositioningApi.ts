import { MEDILOOP_API_BASE } from "@/lib/activeContext";
import type { Pharmacy } from "@/lib/types/overpass.types";

export type PharmacyPositioningMeta = {
  positioningScore: number;
  baseScore: number;
  sponsoredLabel: "sponsored" | "featured" | "promoted" | null;
  campaignId: string | null;
  labels: string[];
  scoreComponents?: Record<string, number>;
  why?: string[];
};

export type PharmacyWithPositioning = Pharmacy & {
  positioning?: PharmacyPositioningMeta | null;
};

export type PharmacyFinderPositionResponse = {
  sortMode: "legacy" | "positioning";
  shadowMode: boolean;
  applyMode: boolean;
  pharmacies: PharmacyWithPositioning[];
};

function toInputItem(p: Pharmacy) {
  const distanceKm =
    typeof p.distance === "number" && Number.isFinite(p.distance)
      ? p.distance
      : null;
  return {
    id: p.id,
    name: p.name,
    source: p.source === "database" ? "database" as const : "overpass" as const,
    tenantId: p.tenantId ?? null,
    distanceKm,
    address: p.address ?? null,
    city: p.city ?? null,
    hasPhone: Boolean(p.phone),
    hasHours: Boolean(p.hours && p.hours !== "Hours not available"),
    isActive: true,
  };
}

function mergePositioningRow(
  original: Pharmacy,
  row: PharmacyFinderPositionResponse["pharmacies"][number],
): PharmacyWithPositioning {
  return {
    ...original,
    positioning: row.positioning ?? null,
  };
}

export async function applyPharmacyFinderPositioning(
  pharmacies: Pharmacy[],
  options: {
    searchQuery?: string;
    countryCode?: string;
    debugPositioning?: boolean;
    authToken?: string | null;
  } = {},
): Promise<PharmacyFinderPositionResponse & { pharmacies: PharmacyWithPositioning[] }> {
  if (!pharmacies.length) {
    return {
      sortMode: "legacy",
      shadowMode: false,
      applyMode: false,
      pharmacies: [],
    };
  }

  const params = new URLSearchParams();
  if (options.debugPositioning) params.set("debugPositioning", "true");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.authToken) {
    headers.Authorization = `Bearer ${options.authToken}`;
  }

  const res = await fetch(
    `${MEDILOOP_API_BASE}/api/pharmacy-finder/position?${params.toString()}`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        pharmacies: pharmacies.map(toInputItem),
        searchQuery: options.searchQuery,
        countryCode: options.countryCode,
      }),
    },
  );

  if (!res.ok) {
    return {
      sortMode: "legacy",
      shadowMode: false,
      applyMode: false,
      pharmacies,
    };
  }

  const body = (await res.json()) as PharmacyFinderPositionResponse;
  const merged = body.pharmacies.map((row) => {
    const original = pharmacies.find((p) => p.id === row.id) ?? ({
      id: row.id,
      name: row.name,
      address: "",
      coordinates: { lat: 0, lon: 0 },
      distance: "—",
      hours: "Hours not available",
      source: row.source === "database" ? "database" : "overpass",
    } as Pharmacy);
    return mergePositioningRow(original, row);
  });
  return { ...body, pharmacies: merged };
}

export function visibilityLabelDisplay(
  label: PharmacyPositioningMeta["sponsoredLabel"],
): string | null {
  if (label === "sponsored") return "Sponsored";
  if (label === "featured") return "Featured";
  if (label === "promoted") return "Promoted";
  return null;
}
