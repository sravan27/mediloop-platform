
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRecoilState } from 'recoil';
import { userLocationState, isUsingLocationState } from '@/store/location/atoms';
import UnifiedHeader from '@/components/layout/UnifiedHeader';
import Footer from '@/components/layout/Footer';
import { toast } from '@/components/ui/use-toast';
import { useAuth } from '@/hooks/auth/useAuth';
import { useDoctorFinder } from '@/hooks/useDoctorFinder';
import { DoctorFinderMap } from '@/components/doctor/finder/DoctorFinderMap';
import SearchHeader from '@/components/pharmacy/SearchHeader';
import { LocationToggle } from '@/components/shared/LocationToggle';
import { Button } from '@/components/ui/button';
import DoctorList from '@/components/doctor/DoctorList';
import { ChevronLeft, ChevronRight, LayoutGrid, List } from 'lucide-react';

const DOCTOR_PAGE_SIZE = 12;

const FindDoctor = () => {
  const [userLocation, setUserLocation] = useRecoilState(userLocationState);
  const [isUsingLocation, setIsUsingLocation] = useRecoilState(isUsingLocationState);

  const { isAuthenticated } = useAuth();
  const [searchCity, setSearchCity] = useState<string>('');
  /** Only switches how doctors are rendered below the map — map stays visible */
  const [doctorListVariant, setDoctorListVariant] = useState<'list' | 'card'>('list');

  const handleMapUnavailable = useCallback(() => {
    toast({
      title: 'Map unavailable',
      description:
        'Add a Mapbox token (free at mapbox.com) for the interactive map. You can still browse the doctor directory below.',
    });
  }, []);
  
  // Use our custom hook for doctor finding logic
  const {
    filteredDoctors,
    isLoading,
    error,
    searchQuery,
    setSearchQuery,
    useLocationFilter,
    setUseLocationFilter,
  } = useDoctorFinder(userLocation);

  const [doctorPage, setDoctorPage] = useState(1);

  const doctorTotal = filteredDoctors.length;
  const doctorTotalPages = Math.max(1, Math.ceil(doctorTotal / DOCTOR_PAGE_SIZE));

  const paginatedDoctors = useMemo(() => {
    const start = (doctorPage - 1) * DOCTOR_PAGE_SIZE;
    return filteredDoctors.slice(start, start + DOCTOR_PAGE_SIZE);
  }, [filteredDoctors, doctorPage]);

  useEffect(() => {
    setDoctorPage(1);
  }, [searchQuery]);

  useEffect(() => {
    setDoctorPage((p) => Math.min(p, doctorTotalPages));
  }, [doctorTotalPages]);

  // Show error if API fails
  useEffect(() => {
    if (error) {
      console.error('Error loading doctors:', error);
      toast({
        title: "Error loading doctors",
        description: "There was a problem loading doctor data. Please try again later.",
        variant: "destructive"
      });
    }
  }, [error]);

  const handleCitySearch = (city: string) => {
    setSearchCity(city);
    setSearchQuery(city);
  };

  const handleConnectDoctor = (doctorId: string, source?: string) => {
    if (!isAuthenticated) {
      toast({
        title: "Login Required",
        description: "Please login to connect with doctors.",
      });
      return;
    }

    if (source === 'overpass') {
      toast({
        title: "Information",
        description: "Connection requests are only available for registered doctors.",
      });
      return;
    }
    
    toast({
      title: "Connect with Doctor",
      description: `Request sent to doctor`,
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <UnifiedHeader />
      
      <main className="flex-1 w-full">
        <div className="container mx-auto py-8 px-4">
          <SearchHeader onSearch={handleCitySearch} title="Find a Doctor Near You" />
          
          <LocationToggle
            showDefaultLocation={isUsingLocation}
            onLocationToggle={(checked) => {
              if (!checked) {
                setUserLocation({ lat: 49.8153, lon: 6.1296 }); // Luxembourg default
                setIsUsingLocation(false);
              } else {
                if ("geolocation" in navigator) {
                  navigator.geolocation.getCurrentPosition(
                    (position) => {
                      setUserLocation({
                        lat: position.coords.latitude,
                        lon: position.coords.longitude
                      });
                      setIsUsingLocation(true);
                      toast({
                        title: "Using your location",
                        description: "Showing doctors near you",
                      });
                    },
                    (error) => {
                      console.error('Geolocation error:', error);
                      setUserLocation({ lat: 49.8153, lon: 6.1296 });
                      setIsUsingLocation(false);
                      toast({
                        title: "Location Error",
                        description: "Could not get your location. Using default location instead.",
                        variant: "destructive",
                      });
                    }
                  );
                }
              }
            }}
          />

          <div className="w-full max-w-6xl mx-auto space-y-4">
            <div className="h-[600px] rounded-lg overflow-hidden border border-border">
              <DoctorFinderMap
                doctors={filteredDoctors}
                userLocation={isUsingLocation ? userLocation : null}
                useLocationFilter={useLocationFilter}
                onDoctorSelect={(doctorId, source) =>
                  handleConnectDoctor(doctorId, source)
                }
                onMapUnavailable={handleMapUnavailable}
              />
            </div>

            <div className="flex justify-between items-center flex-wrap gap-3">
              <div>
                <h2 className="text-xl font-semibold">
                  {isLoading
                    ? 'Finding doctors...'
                    : doctorTotal > 0
                      ? `Found ${doctorTotal} doctors`
                      : 'No doctors found'}
                </h2>
                {!isLoading && doctorTotal > 0 && (
                  <p className="text-sm text-muted-foreground mt-1">
                    Showing{' '}
                    {(doctorPage - 1) * DOCTOR_PAGE_SIZE + 1}
                    {'–'}
                    {Math.min(doctorPage * DOCTOR_PAGE_SIZE, doctorTotal)} of{' '}
                    {doctorTotal}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={doctorListVariant === 'list' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setDoctorListVariant('list')}
                >
                  <List className="h-4 w-4 mr-1" />
                  List
                </Button>
                <Button
                  type="button"
                  variant={doctorListVariant === 'card' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setDoctorListVariant('card')}
                >
                  <LayoutGrid className="h-4 w-4 mr-1" />
                  Card
                </Button>
              </div>
            </div>

            <DoctorList
              doctors={paginatedDoctors}
              isLoading={isLoading}
              onConnect={() => {}}
              searchCity={searchCity}
              variant={doctorListVariant}
            />

            {!isLoading && doctorTotal > DOCTOR_PAGE_SIZE && (
              <nav
                className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 pb-1"
                aria-label="Doctor list pagination"
              >
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={doctorPage <= 1}
                    onClick={() => setDoctorPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    Previous
                  </Button>
                  <span className="text-sm text-muted-foreground tabular-nums px-2 min-w-[8rem] text-center">
                    Page {doctorPage} of {doctorTotalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={doctorPage >= doctorTotalPages}
                    onClick={() =>
                      setDoctorPage((p) => Math.min(doctorTotalPages, p + 1))
                    }
                  >
                    Next
                    <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </nav>
            )}
          </div>
        </div>
      </main>
      
      <Footer />
    </div>
  );
};

export default FindDoctor;
