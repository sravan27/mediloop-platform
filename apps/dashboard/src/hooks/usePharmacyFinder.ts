import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { searchPharmacies } from "@/lib/overpass";
import {
  fetchPharmacyDirectoryNeon,
  type NeonPharmacyDirectoryRow,
} from "@/services/publicDiscoverApi";
import { fetchPatientAddressesApi } from "@/services/clinicalApi";
import { getCoordinates } from "@/services/geocoding";
import { calculateDistance } from "@/lib/utils/distance";
import { useRecoilValue } from "recoil";
import { selectedCountryState } from "@/store/location/atoms";
import { useAuth } from "@/hooks/auth/useAuth";
import type { Pharmacy } from "@/lib/types/overpass.types";
import {
  applyPharmacyFinderPositioning,
  type PharmacyWithPositioning,
} from "@/services/pharmacyFinderPositioningApi";

function numericDistanceKm(p: Pharmacy): number {
  const x = p.distance;
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string") {
    const n = parseFloat(x);
    if (Number.isFinite(n)) return n;
  }
  return Number.POSITIVE_INFINITY;
}

/** Registered Mediloop pharmacies first; then distance; then name. */
function sortPharmaciesMediloopFirst(pharmacies: Pharmacy[]): Pharmacy[] {
  const tier = (p: Pharmacy) => (p.source === "database" ? 0 : 1);
  return [...pharmacies].sort((a, b) => {
    const t = tier(a) - tier(b);
    if (t !== 0) return t;
    const da = numericDistanceKm(a);
    const db = numericDistanceKm(b);
    if (da !== db) return da - db;
    return (a.name || "").localeCompare(b.name || "", undefined, {
      sensitivity: "base",
    });
  });
}

type FinderAnchor =
  | { mode: "country" }
  | { mode: "home"; lat: number; lon: number };

const FINDER_COUNTRY_ANCHOR: FinderAnchor = { mode: "country" };

const HOME_RADIUS_START_M = 2000;
const HOME_RADIUS_STEP_M = 2000;
const HOME_RADIUS_MAX_M = 50000;

function mapDbPharmacy(
  row: NeonPharmacyDirectoryRow,
  anchor: FinderAnchor,
): Pharmacy {
  const lat = row.visit_lat == null ? null : Number(row.visit_lat);
  const lng = row.visit_lng == null ? null : Number(row.visit_lng);
  const cityLine = [row.postal_code, row.city].filter(Boolean).join(" ");
  const address =
    row.address?.trim() ||
    cityLine ||
    "Address not available";

  let distance: number | string = "—";
  if (
    anchor.mode === "home" &&
    lat != null &&
    lng != null &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  ) {
    distance = calculateDistance(anchor.lat, anchor.lon, lat, lng);
  }

  return {
    id: row.id,
    tenantId: row.id,
    name: row.display_name?.trim() || "Pharmacy",
    address,
    city: row.city ?? undefined,
    postal_code: row.postal_code ?? undefined,
    distance,
    hours: row.hours?.trim() || "Hours not available",
    phone: row.phone ?? undefined,
    email: row.email ?? undefined,
    source: "database",
    coordinates:
      lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)
        ? { lat, lon: lng }
        : { lat: 49.8153, lon: 6.1296 },
  };
}

async function fetchOverpassForAnchor(
  anchor: FinderAnchor,
): Promise<Pharmacy[]> {
  const refLat = anchor.mode === "home" ? anchor.lat : 49.8153;
  const refLon = anchor.mode === "home" ? anchor.lon : 6.1296;

  if (anchor.mode === "home") {
    let radius = HOME_RADIUS_START_M;
    let last: Pharmacy[] = [];
    while (radius <= HOME_RADIUS_MAX_M) {
      last = await searchPharmacies(refLat, refLon, radius);
      if (last.length > 0) break;
      radius += HOME_RADIUS_STEP_M;
    }
    return last;
  }

  return searchPharmacies(refLat, refLon, 0);
}

export const usePharmacyFinder = (
  _userLocation: { lat: number; lon: number } | null,
) => {
  void _userLocation;
  const queryClient = useQueryClient();
  const selectedCountry = useRecoilValue(selectedCountryState);
  const { isAuthenticated, user, profile } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [useLocationFilter, setUseLocationFilter] = useState(false);

  const needsAddressAnchor = Boolean(isAuthenticated && user?.id);
  const countryCode = (selectedCountry || "LU").toUpperCase();

  const {
    data: anchorMode,
    isPending: anchorPending,
    isError: anchorError,
  } = useQuery({
    queryKey: ["finder-pharmacy-address-anchor", user?.id],
    enabled: needsAddressAnchor,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<FinderAnchor> => {
      try {
        const rows = await fetchPatientAddressesApi();
        const def = rows.find((a) => a.is_default);
        if (!def) return FINDER_COUNTRY_ANCHOR;
        const q = [def.street, def.city, def.postal_code, def.country]
          .filter(Boolean)
          .join(", ");
        if (!q.trim()) return FINDER_COUNTRY_ANCHOR;
        const coords = await getCoordinates(q);
        if (!coords) return FINDER_COUNTRY_ANCHOR;
        const plat = parseFloat(coords.lat);
        const plon = parseFloat(coords.lon);
        if (!Number.isFinite(plat) || !Number.isFinite(plon)) {
          return FINDER_COUNTRY_ANCHOR;
        }
        return { mode: "home", lat: plat, lon: plon };
      } catch {
        return FINDER_COUNTRY_ANCHOR;
      }
    },
  });

  const resolvedAnchor = useMemo((): FinderAnchor | null => {
    if (!needsAddressAnchor) return FINDER_COUNTRY_ANCHOR;
    if (anchorPending) return null;
    if (anchorError) return FINDER_COUNTRY_ANCHOR;
    return anchorMode ?? FINDER_COUNTRY_ANCHOR;
  }, [needsAddressAnchor, anchorPending, anchorError, anchorMode]);

  const pharmaciesQueryKey = useMemo(() => {
    if (resolvedAnchor === null) {
      return ["pharmacies-finder", countryCode, "pending"] as const;
    }
    if (resolvedAnchor.mode === "home") {
      return [
        "pharmacies-finder",
        countryCode,
        "home",
        resolvedAnchor.lat.toFixed(5),
        resolvedAnchor.lon.toFixed(5),
      ] as const;
    }
    return ["pharmacies-finder", countryCode, "country"] as const;
  }, [countryCode, resolvedAnchor]);

  const {
    data: pharmacies,
    isLoading: pharmaciesQueryLoading,
    error,
  } = useQuery({
    queryKey: pharmaciesQueryKey,
    enabled: resolvedAnchor !== null,
    queryFn: async () => {
      const anchor = resolvedAnchor!;
      const neonRows = await fetchPharmacyDirectoryNeon();
      const formattedDb = neonRows.map((row) => mapDbPharmacy(row, anchor));
      const overpassPharmacies = await fetchOverpassForAnchor(anchor);
      return sortPharmaciesMediloopFirst([
        ...formattedDb,
        ...overpassPharmacies,
      ]);
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 2,
    retryDelay: 1000,
  });

  const accessToken =
    typeof window !== "undefined"
      ? localStorage.getItem("access_token") ?? localStorage.getItem("accessToken")
      : null;

  const {
    data: positioningResult,
    isFetching: positioningFetching,
  } = useQuery({
    queryKey: [
      "pharmacies-positioning",
      pharmaciesQueryKey,
      searchQuery,
      countryCode,
    ],
    enabled: Boolean(pharmacies?.length),
    staleTime: 60 * 1000,
    queryFn: async () =>
      applyPharmacyFinderPositioning(pharmacies as Pharmacy[], {
        searchQuery,
        countryCode,
        authToken: accessToken,
        debugPositioning:
          import.meta.env.DEV ||
          (profile?.role ?? "").toLowerCase() === "superadmin",
      }),
  });

  const positioningSortMode = positioningResult?.sortMode ?? "legacy";
  const displayPharmacies: PharmacyWithPositioning[] =
    positioningResult?.pharmacies ??
    (pharmacies as PharmacyWithPositioning[]) ??
    [];

  const filteredPharmacies = useMemo(() => {
    if (!displayPharmacies.length) return [] as PharmacyWithPositioning[];

    let filtered = [...displayPharmacies];

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          p.address.toLowerCase().includes(query) ||
          (p.city?.toLowerCase().includes(query) ?? false),
      );
    }

    if (useLocationFilter && _userLocation) {
      filtered = filtered.filter((p) => {
        const d = numericDistanceKm(p);
        return Number.isFinite(d) && d <= 2;
      });
    }

    if (positioningSortMode === "legacy") {
      return sortPharmaciesMediloopFirst(filtered);
    }
    return filtered;
  }, [
    displayPharmacies,
    searchQuery,
    useLocationFilter,
    _userLocation,
    positioningSortMode,
  ]);

  const isLoading =
    (needsAddressAnchor && anchorPending) ||
    pharmaciesQueryLoading ||
    positioningFetching;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["pharmacies-finder"] });
    queryClient.invalidateQueries({ queryKey: ["defaultPharmacy"] });
    queryClient.invalidateQueries({ queryKey: ["me", "preferred-pharmacy"] });
  };

  return {
    pharmacies: Array.isArray(pharmacies) ? pharmacies : ([] as Pharmacy[]),
    filteredPharmacies,
    isLoading,
    error,
    searchQuery,
    setSearchQuery,
    useLocationFilter,
    setUseLocationFilter,
    invalidatePreferredPharmacy: invalidate,
  };
};
