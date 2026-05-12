import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { searchDoctors } from "@/lib/overpass";
import { fetchDoctorDirectoryNeon } from "@/services/publicDiscoverApi";
import { fetchPatientAddressesApi } from "@/services/clinicalApi";
import { getCoordinates } from "@/services/geocoding";
import { useRecoilValue } from "recoil";
import { selectedCountryState } from "@/store/location/atoms";
import { useAuth } from "@/hooks/auth/useAuth";
import type { Doctor } from "@/lib/types/overpass.types";

function numericDistanceMiles(d: Doctor): number {
  const x = d.distance;
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string") {
    const n = parseFloat(x);
    if (Number.isFinite(n)) return n;
  }
  return Number.POSITIVE_INFINITY;
}

/** Registered Mediloop doctors first; then distance (OSM); then name. */
function sortDoctorsMediloopFirst(doctors: Doctor[]): Doctor[] {
  const tier = (d: Doctor) => (d.source === "database" ? 0 : 1);
  return [...doctors].sort((a, b) => {
    const t = tier(a) - tier(b);
    if (t !== 0) return t;
    const da = numericDistanceMiles(a);
    const db = numericDistanceMiles(b);
    if (da !== db) return da - db;
    return (a.full_name || "").localeCompare(b.full_name || "", undefined, {
      sensitivity: "base",
    });
  });
}

type FinderAnchor =
  | { mode: "country" }
  | { mode: "home"; lat: number; lon: number };

/** Stable reference for React Query keys and dependency comparisons */
const FINDER_COUNTRY_ANCHOR: FinderAnchor = { mode: "country" };

const HOME_RADIUS_START_M = 2000;
const HOME_RADIUS_STEP_M = 2000;
const HOME_RADIUS_MAX_M = 50000;

async function fetchOverpassForAnchor(
  anchor: FinderAnchor,
  countryCode: string,
): Promise<Doctor[]> {
  if (anchor.mode === "home") {
    let radius = HOME_RADIUS_START_M;
    let last: Doctor[] = [];
    while (radius <= HOME_RADIUS_MAX_M) {
      last = await searchDoctors(
        anchor.lat,
        anchor.lon,
        radius,
        countryCode,
      );
      if (last.length > 0) break;
      radius += HOME_RADIUS_STEP_M;
    }
    return last;
  }
  return searchDoctors(null, null, 0, countryCode);
}

export const useDoctorFinder = (
  _userLocation: { lat: number; lon: number } | null,
) => {
  void _userLocation;
  const selectedCountry = useRecoilValue(selectedCountryState);
  const { isAuthenticated, user } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [useLocationFilter, setUseLocationFilter] = useState(false);

  const needsAddressAnchor = Boolean(isAuthenticated && user?.id);

  const {
    data: anchorMode,
    isPending: anchorPending,
    isError: anchorError,
  } = useQuery({
    queryKey: ["finder-address-anchor", user?.id],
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

  const countryCode = (selectedCountry || "LU").toUpperCase();

  const doctorsQueryKey = useMemo(() => {
    if (resolvedAnchor === null) {
      return ["doctors-finder", countryCode, "pending"] as const;
    }
    if (resolvedAnchor.mode === "home") {
      return [
        "doctors-finder",
        countryCode,
        "home",
        resolvedAnchor.lat.toFixed(5),
        resolvedAnchor.lon.toFixed(5),
      ] as const;
    }
    return ["doctors-finder", countryCode, "country"] as const;
  }, [countryCode, resolvedAnchor]);

  const {
    data: doctors,
    isLoading: doctorsQueryLoading,
    error,
  } = useQuery({
    queryKey: doctorsQueryKey,
    enabled: resolvedAnchor !== null,
    queryFn: async () => {
      try {
        const anchor = resolvedAnchor!;
        const neonRows = await fetchDoctorDirectoryNeon();

        const formattedDbDoctors: Doctor[] = neonRows.map((doctor) => ({
          id: doctor.id,
          full_name: doctor.full_name || "Unknown Doctor",
          city: doctor.city || "Unknown location",
          license_number: doctor.license_number || "Not specified",
          email: doctor.email ?? undefined,
          source: "database" as const,
          coordinates: null,
        }));

        const overpassDoctors = await fetchOverpassForAnchor(
          anchor,
          countryCode,
        );

        const allDoctors = sortDoctorsMediloopFirst([
          ...formattedDbDoctors,
          ...overpassDoctors,
        ]);
        return allDoctors;
      } catch (err) {
        console.error("Error in useDoctorFinder:", err);
        return [] as Doctor[];
      }
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 2,
    retryDelay: 1000,
  });

  const filteredDoctors = useMemo(() => {
    if (!doctors) return [] as Doctor[];

    let filtered = [...doctors];

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((doctor) => {
        return (
          doctor.full_name?.toLowerCase().includes(query) ||
          doctor.city?.toLowerCase().includes(query) ||
          doctor.license_number?.toLowerCase().includes(query)
        );
      });
    }

    if (useLocationFilter && _userLocation) {
      filtered = filtered.filter((doctor) => {
        if (doctor.distance !== undefined) return true;
        return true;
      });
    }

    return sortDoctorsMediloopFirst(filtered);
  }, [doctors, searchQuery, useLocationFilter, _userLocation]);

  const isLoading =
    (needsAddressAnchor && anchorPending) || doctorsQueryLoading;

  return {
    doctors: Array.isArray(doctors) ? doctors : ([] as Doctor[]),
    filteredDoctors,
    isLoading,
    error,
    searchQuery,
    setSearchQuery,
    useLocationFilter,
    setUseLocationFilter,
  };
};
