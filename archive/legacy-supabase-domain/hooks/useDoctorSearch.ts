import { useQuery } from "@tanstack/react-query";
import { searchDoctors } from "@/lib/overpass";
import { useRecoilValue } from "recoil";
import { selectedCountryState } from "@/store/location/atoms";
import { fetchDoctorDirectoryNeon } from "@/services/publicDiscoverApi";

interface Doctor {
  id: string;
  full_name: string;
  city: string | null;
  license_number: string;
  phone?: string | null;
  email?: string | null;
  hours?: string | null;
  distance?: number;
  source?: "database" | "overpass";
  coordinates?: { lat: number; lon: number } | null;
  address?: string;
}

// Haversine distance in km, with a guard for invalid coordinates.
function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number | "Invalid coordinates" {
  if (isNaN(lat1) || isNaN(lon1) || isNaN(lat2) || isNaN(lon2)) {
    return "Invalid coordinates";
  }
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Doctor search used by the legacy DoctorSearch component (PatientDashboard)
 * and the orphaned SearchDoctors page.
 *
 * Migrated off Supabase: registered Mediloop doctors are pulled from the Neon
 * backend via `/api/public/doctor-directory` (one round-trip, single JOIN).
 * Public OSM doctors come from the same Overpass call shared with the newer
 * `useDoctorFinder` hook.
 */
export const useDoctorSearch = (
  coordinates: { lat: number; lon: number } | null,
  searchRadius: number,
) => {
  const selectedCountry = useRecoilValue(selectedCountryState);

  const { data: doctors, isLoading, error } = useQuery({
    queryKey: [
      "doctors",
      coordinates?.lat,
      coordinates?.lon,
      searchRadius,
      selectedCountry,
    ],
    queryFn: async (): Promise<Doctor[]> => {
      console.log(
        `Starting doctor search with coordinates: ${
          JSON.stringify(coordinates)
        }, radius: ${searchRadius}, country: ${selectedCountry}`,
      );

      try {
        const neonRows = await fetchDoctorDirectoryNeon();
        const formattedDbDoctors: Doctor[] = neonRows.map((doc) => ({
          id: doc.id,
          full_name: doc.full_name || "Doctor",
          city: doc.city || "Unknown location",
          license_number: doc.license_number || "",
          email: doc.email,
          phone: null,
          hours: doc.hours ?? null,
          address: doc.address ?? "",
          source: "database",
          coordinates: null,
          distance: undefined,
        }));

        // Public OSM doctors — same path the rest of Find-a-GP uses.
        let formattedOverpassDoctors: Doctor[] = [];
        try {
          const countryCode = selectedCountry || "LU";
          console.log(
            `Searching for doctors from Overpass with country: ${countryCode}`,
          );

          const overpassDoctors = coordinates
            ? await searchDoctors(
                coordinates.lat,
                coordinates.lon,
                searchRadius * 2,
                countryCode,
              )
            : await searchDoctors(null, null, 0, countryCode);

          if (!Array.isArray(overpassDoctors)) {
            console.error(
              "Invalid response from searchDoctors:",
              overpassDoctors,
            );
          } else {
            console.log("Raw Overpass results:", overpassDoctors.length);
            formattedOverpassDoctors = overpassDoctors
              .filter((doc) => doc && typeof doc === "object")
              .map((doc) => {
                let distance: number | undefined = undefined;
                if (doc.coordinates?.lat && doc.coordinates?.lon && coordinates) {
                  const docLat = parseFloat(String(doc.coordinates.lat));
                  const docLon = parseFloat(String(doc.coordinates.lon));
                  if (!isNaN(docLat) && !isNaN(docLon)) {
                    const calculatedDist = calculateDistance(
                      coordinates.lat,
                      coordinates.lon,
                      docLat,
                      docLon,
                    );
                    if (typeof calculatedDist === "number") {
                      distance = parseFloat(calculatedDist.toFixed(1));
                    }
                  }
                }

                return {
                  ...doc,
                  city: doc.city || doc.address || "Unknown location",
                  source: "overpass" as const,
                  distance,
                };
              });
            console.log(
              "Overpass doctors found:",
              formattedOverpassDoctors.length,
            );
          }
        } catch (overpassError) {
          console.error("Error fetching overpass doctors:", overpassError);
        }

        const allDoctors: Doctor[] = [
          ...formattedDbDoctors,
          ...formattedOverpassDoctors,
        ];

        // Deduplicate by id (registered doctors from Neon may overlap with
        // OSM entries that share the same string id, though it's unlikely
        // given OSM ids are numeric and Mediloop ids are UUIDs).
        const doctorMap = new Map<string, Doctor>();
        for (const d of allDoctors) {
          if (d && d.id) doctorMap.set(d.id, d);
        }

        let result = Array.from(doctorMap.values());
        if (coordinates) {
          result = result.sort((a, b) => {
            if (a.distance === undefined && b.distance === undefined) return 0;
            if (a.distance === undefined) return 1;
            if (b.distance === undefined) return -1;
            return a.distance - b.distance;
          });
        }

        console.log("Final doctor count:", result.length);
        return result;
      } catch (err) {
        console.error("Error in useDoctorSearch:", err);
        return [];
      }
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 30 * 60 * 1000,
    retry: 2,
    refetchOnWindowFocus: false,
    refetchOnMount: true,
    refetchInterval: false,
  });

  return {
    doctors: Array.isArray(doctors) ? doctors : ([] as Doctor[]),
    isLoading,
    error,
  };
};
