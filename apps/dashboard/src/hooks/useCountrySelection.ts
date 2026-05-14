
import { useState, useEffect, useRef } from "react";
import { useRecoilState } from "recoil";
import { userLocationState } from "@/store/location/atoms";
import { Address } from "@/types/domain";
import { useAuth } from "@/hooks/auth/useAuth";
import { getAccessToken } from "@/lib/activeContext";
import { fetchPatientAddressesApi } from "@/services/clinicalApi";

type Country = {
  code: string;
  name: string;
  coordinates: { lat: number; lon: number };
};

const AVAILABLE_COUNTRIES: Country[] = [
  { 
    code: "LU", 
    name: "Luxembourg", 
    coordinates: { lat: 49.8153, lon: 6.1296 }
  },
  { 
    code: "FR", 
    name: "France", 
    coordinates: { lat: 46.603354, lon: 1.888334 }
  }
];

export const useCountrySelection = () => {
  const [open, setOpen] = useState(false); // Initialize as closed by default
  const [selectedCountry, setSelectedCountry] = useState<string>("LU");
  const [userLocation, setUserLocation] = useRecoilState(userLocationState);
  const { isAuthenticated, user } = useAuth();
  const [mainAddress, setMainAddress] = useState<Address | null>(null);
  const [initialCheckDone, setInitialCheckDone] = useState(false);
  const [selectionComplete, setSelectionComplete] = useState(false);

  // Tracks the user identity we've already done the initial address check for.
  // The previous version listed `user`, `userLocation`, and `setUserLocation` in
  // the effect deps and re-fired the check 5x on the home page (React Strict
  // Mode double-invoke + parent re-renders propagating a fresh `user` reference
  // even though the user.id hadn't changed). The ref dedupes by user identity
  // so the check runs exactly once per logged-in user.
  const hasCheckedForUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const currentUserId = user?.id ?? null;
    if (hasCheckedForUserIdRef.current === currentUserId) return;
    hasCheckedForUserIdRef.current = currentUserId;

    let shouldShowDialog = false;

    const checkUserAddress = async () => {
      console.log("CountrySelector: Checking user address and country selection");

      // First check localStorage for a saved country selection
      try {
        const savedCountry = localStorage.getItem('selectedCountry');
        if (savedCountry) {
          console.log("CountrySelector: Found saved country:", savedCountry);
          setSelectedCountry(savedCountry);
          const country = AVAILABLE_COUNTRIES.find(c => c.code === savedCountry);
          if (country) {
            setUserLocation(country.coordinates);
            shouldShowDialog = false;
            setSelectionComplete(true);
          }
        } else {
          // Only check user address if no country in localStorage
          if (isAuthenticated && user && getAccessToken()) {
            console.log("CountrySelector: User is authenticated, checking for default address");
            try {
              const rows = await fetchPatientAddressesApi();
              const defaultRow = rows.find((r) => r.is_default) ?? null;

              if (defaultRow) {
                console.log("CountrySelector: Found default address:", defaultRow);
                setMainAddress(defaultRow as unknown as Address);

                if (defaultRow.country === "Luxembourg" || defaultRow.country === "LU") {
                  const luCoords = AVAILABLE_COUNTRIES.find(c => c.code === "LU")?.coordinates;
                  if (luCoords) setUserLocation(luCoords);
                  shouldShowDialog = false;
                  setSelectionComplete(true);
                } else if (defaultRow.country === "France" || defaultRow.country === "FR") {
                  const frCoords = AVAILABLE_COUNTRIES.find(c => c.code === "FR")?.coordinates;
                  if (frCoords) setUserLocation(frCoords);
                  shouldShowDialog = false;
                  setSelectionComplete(true);
                } else {
                  // If country not recognized, we need to show the dialog
                  shouldShowDialog = true;
                  setSelectionComplete(false);
                }
              } else {
                console.log("CountrySelector: No default address found");
                shouldShowDialog = true;
                setSelectionComplete(false);
              }
            } catch (e) {
              console.error("Error fetching address:", e);
              shouldShowDialog = true;
              setSelectionComplete(false);
            }
          } else {
            // Not authenticated and no savedCountry
            console.log("CountrySelector: User is not authenticated and no saved country");
            shouldShowDialog = true;
            setSelectionComplete(false);
          }
        }
      } catch (e) {
        console.error("Error reading from localStorage:", e);
        shouldShowDialog = true;
        setSelectionComplete(false);
      }

      console.log("CountrySelector: Setting dialog open state to:", shouldShowDialog);
      setOpen(shouldShowDialog);
      setInitialCheckDone(true);
    };

    checkUserAddress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, user?.id]);

  // Cross-tab storage listener — attached once on mount so it isn't torn down
  // and re-attached every time auth state changes.
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      console.log("CountrySelector: Storage event detected", e);
      if (e.key === null || e.key === 'selectedCountry') {
        console.log("CountrySelector: Storage clear or selectedCountry change detected");
        if (!localStorage.getItem('selectedCountry')) {
          setOpen(true);
          setSelectionComplete(false);
        } else {
          setSelectionComplete(true);
          setOpen(false);
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);
  
  // Apply style changes when dialog is open
  useEffect(() => {
    if (open) {
      const style = document.createElement('style');
      style.id = 'country-selector-overlay-style';
      style.innerHTML = `
        .navigation-menu-trigger {
          background-color: transparent !important;
          color: rgba(0,0,0,0.5) !important;
        }
        [data-state="open"] .navigation-menu-trigger {
          background-color: transparent !important;
          color: rgba(0,0,0,0.5) !important;
        }
      `;
      document.head.appendChild(style);
    } else {
      const style = document.getElementById('country-selector-overlay-style');
      if (style) {
        document.head.removeChild(style);
      }
    }

    return () => {
      const style = document.getElementById('country-selector-overlay-style');
      if (style) {
        document.head.removeChild(style);
      }
    };
  }, [open]);

  const handleSelectCountry = () => {
    console.log("CountrySelector: Selecting country:", selectedCountry);
    const country = AVAILABLE_COUNTRIES.find(c => c.code === selectedCountry);
    if (country) {
      setUserLocation(country.coordinates);
      try {
        localStorage.setItem('selectedCountry', selectedCountry);
        console.log("CountrySelector: Country saved to localStorage");
        setSelectionComplete(true);
        setOpen(false); // Explicitly close the dialog
      } catch (e) {
        console.error("Error saving to localStorage:", e);
      }
    }
  };

  return {
    open,
    setOpen,
    selectedCountry,
    setSelectedCountry,
    selectionComplete,
    handleSelectCountry,
    AVAILABLE_COUNTRIES
  };
};
