import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import { getAccessToken } from "@/lib/activeContext";
import { fetchPatientAddressesApi } from "@/services/clinicalApi";
import type { LocationPreference } from "@/types/luxembourg";

/**
 * Detect a sensible location preference from the user's default saved address.
 *
 * Slice 6 of the Supabase → Neon migration replaced the direct
 * `supabase.from('addresses')` read with `fetchPatientAddressesApi`, the
 * canonical Neon endpoint shared by patients, doctors and pharmacists.
 */
export const useLocationDetection = () => {
  const { profile } = useAuth();
  const [locationPreference, setLocationPreference] =
    useState<LocationPreference>({
      country: "LU",
      isLuxembourg: true,
      detectedFromAddress: false,
    });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const detectLocation = async () => {
      if (!profile?.id || !getAccessToken()) {
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);

        const rows = await fetchPatientAddressesApi();
        const defaultRow = rows.find((r) => r.is_default);

        if (defaultRow?.country) {
          const addressCountry = defaultRow.country;
          setLocationPreference({
            country: addressCountry,
            isLuxembourg: addressCountry === "LU",
            detectedFromAddress: true,
          });
        } else {
          setLocationPreference({
            country: "LU",
            isLuxembourg: true,
            detectedFromAddress: false,
          });
        }
      } catch (error) {
        console.error("Error detecting location:", error);
        setLocationPreference({
          country: "LU",
          isLuxembourg: true,
          detectedFromAddress: false,
        });
      } finally {
        setIsLoading(false);
      }
    };

    detectLocation();
  }, [profile?.id]);

  const updateCountryPreference = async (country: string) => {
    if (!profile?.id) return;

    try {
      localStorage.setItem(`country_preference_${profile.id}`, country);

      setLocationPreference({
        country,
        isLuxembourg: country === "LU",
        detectedFromAddress: false,
      });
    } catch (error) {
      console.error("Error updating country preference:", error);
    }
  };

  return {
    locationPreference,
    isLoading,
    updateCountryPreference,
    isLuxembourg: locationPreference.isLuxembourg,
  };
};
