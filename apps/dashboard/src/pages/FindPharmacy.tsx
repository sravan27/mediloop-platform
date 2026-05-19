
import React, { useState, useEffect, useMemo } from "react";
import { useRecoilState } from "recoil";
import { userLocationState, isUsingLocationState } from "@/store/location/atoms";
import UnifiedHeader from "@/components/layout/UnifiedHeader";
import Footer from "@/components/layout/Footer";
import { toast } from "@/components/ui/use-toast";
import { usePharmacyFinder } from "@/hooks/usePharmacyFinder";
import { PharmacyFinderMap } from "@/components/pharmacy/finder/PharmacyFinderMap";
import SearchHeader from "@/components/pharmacy/SearchHeader";
import { LocationToggle } from "@/components/shared/LocationToggle";
import { PharmacyFinderList } from "@/components/pharmacy/finder/PharmacyFinderList";
import { PharmacySearch } from "@/components/pharmacy/finder/PharmacySearch";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, LayoutGrid, List } from "lucide-react";

const PHARMACY_PAGE_SIZE = 12;

const FindPharmacy = () => {
  const [userLocation, setUserLocation] = useRecoilState(userLocationState);
  const [isUsingLocation, setIsUsingLocation] = useRecoilState(
    isUsingLocationState,
  );
  const [listVariant, setListVariant] = useState<"list" | "card">("card");

  const {
    filteredPharmacies,
    isLoading,
    error,
    searchQuery,
    setSearchQuery,
    useLocationFilter,
    setUseLocationFilter,
    invalidatePreferredPharmacy,
  } = usePharmacyFinder(userLocation);

  const [page, setPage] = useState(1);
  const total = filteredPharmacies.length;
  const totalPages = Math.max(1, Math.ceil(total / PHARMACY_PAGE_SIZE));

  const paginated = useMemo(() => {
    const start = (page - 1) * PHARMACY_PAGE_SIZE;
    return filteredPharmacies.slice(start, start + PHARMACY_PAGE_SIZE);
  }, [filteredPharmacies, page]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery]);

  useEffect(() => {
    setPage((p) => Math.min(p, totalPages));
  }, [totalPages]);

  useEffect(() => {
    if (error) {
      toast({
        title: "Error loading pharmacies",
        description:
          "There was a problem loading pharmacy data. Please try again later.",
        variant: "destructive",
      });
    }
  }, [error]);

  const handleCitySearch = (city: string) => {
    setSearchQuery(city);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <UnifiedHeader />

      <main className="flex-1 w-full">
        <div className="container mx-auto py-8 px-4">
          <SearchHeader
            onSearch={handleCitySearch}
            title="Find a Pharmacy Near You"
          />

          <p className="text-sm text-muted-foreground mb-4 max-w-3xl">
            Pharmacies registered on Mediloop appear first. Additional locations
            are listed from OpenStreetMap and can be invited to join the platform.
          </p>

          <PharmacySearch
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            useLocationFilter={useLocationFilter}
            setUseLocationFilter={setUseLocationFilter}
            userLocation={userLocation}
          />

          <LocationToggle
            showDefaultLocation={isUsingLocation}
            onLocationToggle={(checked) => {
              if (!checked) {
                setUserLocation({ lat: 49.8153, lon: 6.1296 });
                setIsUsingLocation(false);
              } else if ("geolocation" in navigator) {
                navigator.geolocation.getCurrentPosition(
                  (position) => {
                    setUserLocation({
                      lat: position.coords.latitude,
                      lon: position.coords.longitude,
                    });
                    setIsUsingLocation(true);
                    toast({
                      title: "Using your location",
                      description: "Showing pharmacies near you",
                    });
                  },
                  () => {
                    setUserLocation({ lat: 49.8153, lon: 6.1296 });
                    setIsUsingLocation(false);
                    toast({
                      title: "Location error",
                      description: "Using Luxembourg City as default.",
                      variant: "destructive",
                    });
                  },
                );
              }
            }}
          />

          <div className="w-full max-w-6xl mx-auto space-y-4 mt-4">
            <div className="h-[600px] rounded-lg overflow-hidden border border-border">
              <PharmacyFinderMap
                pharmacies={filteredPharmacies}
                userLocation={isUsingLocation ? userLocation : null}
                useLocationFilter={useLocationFilter}
              />
            </div>

            <div className="flex justify-between items-center flex-wrap gap-3">
              <div>
                <h2 className="text-xl font-semibold">
                  {isLoading
                    ? "Finding pharmacies..."
                    : total > 0
                    ? `Found ${total} pharmacies`
                    : "No pharmacies found"}
                </h2>
                {!isLoading && total > 0 && (
                  <p className="text-sm text-muted-foreground mt-1">
                    Showing {(page - 1) * PHARMACY_PAGE_SIZE + 1}–
                    {Math.min(page * PHARMACY_PAGE_SIZE, total)} of {total}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={listVariant === "list" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setListVariant("list")}
                >
                  <List className="h-4 w-4 mr-1" />
                  List
                </Button>
                <Button
                  type="button"
                  variant={listVariant === "card" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setListVariant("card")}
                >
                  <LayoutGrid className="h-4 w-4 mr-1" />
                  Card
                </Button>
              </div>
            </div>

            <PharmacyFinderList
              pharmacies={paginated}
              isLoading={isLoading}
              userLocation={userLocation}
              onPreferredPharmacySet={invalidatePreferredPharmacy}
            />

            {!isLoading && total > PHARMACY_PAGE_SIZE && (
              <nav
                className="flex items-center justify-center gap-2 pt-2 pb-1"
                aria-label="Pharmacy list pagination"
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground tabular-nums px-2">
                  Page {page} of {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </nav>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default FindPharmacy;
