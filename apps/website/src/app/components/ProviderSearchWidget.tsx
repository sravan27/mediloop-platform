import { useState, useEffect, useRef } from 'react';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "./ui/sheet";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Checkbox } from "./ui/checkbox";
import { Slider } from "./ui/slider";
import { Stethoscope, Building2, MapPin, User, ListFilter, Search } from "lucide-react";
import { projectId, publicAnonKey } from "../utils/supabase/client";
import { ProvidersMap } from "./ProvidersMap";
import { useLanguage } from "../contexts/LanguageContext";

interface LocationSuggestion {
  city: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  displayName: string;
}

interface ProviderSuggestion {
  id: string;
  name: string;
  specialty?: string;
  address: string;
  city: string;
  type: "doctor" | "pharmacy";
}

interface ProviderSearchWidgetProps {
  searchType: "doctor" | "pharmacy";
  setSearchType: (type: "doctor" | "pharmacy") => void;
  selectedCountry: string;
}

export function ProviderSearchWidget({ searchType, setSearchType, selectedCountry }: ProviderSearchWidgetProps) {
  const { t } = useLanguage();
  const [practitionerName, setPractitionerName] = useState("");
  const [pharmacyName, setPharmacyName] = useState("");
  const [location, setLocation] = useState("");
  const [locationCoords, setLocationCoords] = useState<{lat: number; lon: number} | null>(null);
  const [radius, setRadius] = useState([10]);
  const [openSaturday, setOpenSaturday] = useState(false);
  const [pharmacieDeGarde, setPharmacieDeGarde] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [showLocationSuggestions, setShowLocationSuggestions] = useState(false);
  const [selectedLocationIndex, setSelectedLocationIndex] = useState(-1);
  const [providerSuggestions, setProviderSuggestions] = useState<ProviderSuggestion[]>([]);
  const [locationSuggestions, setLocationSuggestions] = useState<LocationSuggestion[]>([]);
  const [isLoadingProviders, setIsLoadingProviders] = useState(false);
  const [isLoadingLocations, setIsLoadingLocations] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isLoadingResults, setIsLoadingResults] = useState(false);
  const suggestionRef = useRef<HTMLDivElement>(null);
  const locationSuggestionRef = useRef<HTMLDivElement>(null);
  const providerDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const locationDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const resultsDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const locationAbortControllerRef = useRef<AbortController | null>(null);
  const providerAbortControllerRef = useRef<AbortController | null>(null);
  const resultsAbortControllerRef = useRef<AbortController | null>(null);
  
  useEffect(() => {
    return () => {
      if (locationAbortControllerRef.current) {
        locationAbortControllerRef.current.abort();
      }
      if (providerAbortControllerRef.current) {
        providerAbortControllerRef.current.abort();
      }
      if (resultsAbortControllerRef.current) {
        resultsAbortControllerRef.current.abort();
      }
    };
  }, []);
  
  const fetchLocationSuggestions = async (query: string) => {
    if (query.length < 1) {
      setLocationSuggestions([]);
      return;
    }
    
    if (locationAbortControllerRef.current) {
      locationAbortControllerRef.current.abort();
    }
    
    locationAbortControllerRef.current = new AbortController();
    
    setIsLoadingLocations(true);
    try {
      const url = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/providers/locations?q=${encodeURIComponent(query)}&country=${selectedCountry}`;
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`
        },
        signal: locationAbortControllerRef.current.signal
      });
      
      if (locationAbortControllerRef.current.signal.aborted) {
        return;
      }
      
      const data = await response.json();
      setLocationSuggestions(data.suggestions || []);
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return;
      }
      console.error('Error fetching location suggestions:', error);
      setLocationSuggestions([]);
    } finally {
      if (!locationAbortControllerRef.current?.signal.aborted) {
        setIsLoadingLocations(false);
      }
    }
  };
  
  const fetchProviderSuggestions = async (query: string) => {
    if (query.length < 1) {
      setProviderSuggestions([]);
      return;
    }
    
    if (providerAbortControllerRef.current) {
      providerAbortControllerRef.current.abort();
    }
    
    providerAbortControllerRef.current = new AbortController();
    
    setIsLoadingProviders(true);
    try {
      const params = new URLSearchParams({
        type: searchType,
        q: query,
        country: selectedCountry,
      });
      
      if (location) {
        params.append('location', location);
      }
      
      if (locationCoords) {
        params.append('lat', locationCoords.lat.toString());
        params.append('lon', locationCoords.lon.toString());
      }
      
      const url = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/providers/suggestions?${params}`;
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`
        },
        signal: providerAbortControllerRef.current.signal
      });
      
      if (providerAbortControllerRef.current.signal.aborted) {
        return;
      }
      
      const data = await response.json();
      setProviderSuggestions(data.suggestions || []);
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return;
      }
      console.error('Error fetching provider suggestions:', error);
      setProviderSuggestions([]);
    } finally {
      if (!providerAbortControllerRef.current?.signal.aborted) {
        setIsLoadingProviders(false);
      }
    }
  };

  const fetchSearchResults = async () => {
    if (!locationCoords) {
      setSearchResults([]);
      return;
    }
    
    if (resultsAbortControllerRef.current) {
      resultsAbortControllerRef.current.abort();
    }
    
    resultsAbortControllerRef.current = new AbortController();
    
    setIsLoadingResults(true);
    try {
      const params = new URLSearchParams({
        type: searchType,
        lat: locationCoords.lat.toString(),
        lon: locationCoords.lon.toString(),
        radius: radius[0].toString(),
        country: selectedCountry,
      });
      
      if (openSaturday) {
        params.append('openSaturday', 'true');
      }
      if (pharmacieDeGarde) {
        params.append('onDuty', 'true');
      }
      
      const url = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/providers/search?${params}`;
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`
        },
        signal: resultsAbortControllerRef.current.signal
      });
      
      if (resultsAbortControllerRef.current.signal.aborted) {
        return;
      }
      
      const data = await response.json();
      setSearchResults(data.results || []);
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return;
      }
      console.error('Error fetching search results for map:', error);
      setSearchResults([]);
    } finally {
      if (!resultsAbortControllerRef.current?.signal.aborted) {
        setIsLoadingResults(false);
      }
    }
  };
  
  useEffect(() => {
    if (locationDebounceRef.current) {
      clearTimeout(locationDebounceRef.current);
    }
    
    if (location.length >= 1) {
      locationDebounceRef.current = setTimeout(() => {
        fetchLocationSuggestions(location);
      }, 300);
    } else {
      setLocationSuggestions([]);
    }
    
    return () => {
      if (locationDebounceRef.current) {
        clearTimeout(locationDebounceRef.current);
      }
    };
  }, [location, selectedCountry]);
  
  useEffect(() => {
    if (providerDebounceRef.current) {
      clearTimeout(providerDebounceRef.current);
    }
    
    const query = searchType === "doctor" ? practitionerName : pharmacyName;
    if (query.length >= 1) {
      providerDebounceRef.current = setTimeout(() => {
        fetchProviderSuggestions(query);
      }, 300);
    } else {
      setProviderSuggestions([]);
    }
    
    return () => {
      if (providerDebounceRef.current) {
        clearTimeout(providerDebounceRef.current);
      }
    };
  }, [practitionerName, pharmacyName, searchType, location, locationCoords]);

  useEffect(() => {
    if (resultsDebounceRef.current) {
      clearTimeout(resultsDebounceRef.current);
    }
    
    if (locationCoords) {
      resultsDebounceRef.current = setTimeout(() => {
        fetchSearchResults();
      }, 500);
    } else {
      setSearchResults([]);
    }
    
    return () => {
      if (resultsDebounceRef.current) {
        clearTimeout(resultsDebounceRef.current);
      }
    };
  }, [locationCoords, radius, searchType, openSaturday, pharmacieDeGarde, selectedCountry]);
  
  const getFilteredSuggestions = () => {
    return providerSuggestions.slice(0, 6);
  };

  const getFilteredLocationSuggestions = () => {
    return locationSuggestions.slice(0, 6);
  };

  const filteredSuggestions = getFilteredSuggestions();
  const filteredLocationSuggestions = getFilteredLocationSuggestions();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      
      if (suggestionRef.current && !suggestionRef.current.contains(target)) {
        const isProviderInputClick = target.closest('.provider-input-field');
        if (!isProviderInputClick) {
          setShowSuggestions(false);
          setSelectedIndex(-1);
        }
      }
      
      if (locationSuggestionRef.current && !locationSuggestionRef.current.contains(target)) {
        const isLocationInputClick = target.closest('.location-input-field');
        if (!isLocationInputClick) {
          setShowLocationSuggestions(false);
          setSelectedLocationIndex(-1);
        }
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  
  const activeFiltersCount = (openSaturday ? 1 : 0) + (pharmacieDeGarde ? 1 : 0) + (radius[0] !== 10 ? 1 : 0);

  const handleSearch = () => {
    setShowSuggestions(false);
    setShowLocationSuggestions(false);
    
    const params = new URLSearchParams({
      type: searchType,
      country: selectedCountry,
    });
    
    const query = searchType === "doctor" ? practitionerName : pharmacyName;
    if (query) {
      params.append('q', query);
    }
    
    if (location) {
      params.append('location', location);
    }
    
    if (locationCoords) {
      params.append('lat', locationCoords.lat.toString());
      params.append('lon', locationCoords.lon.toString());
    }
    
    params.append('radius', radius[0].toString());
    if (openSaturday) {
      params.append('openSaturday', 'true');
    }
    if (pharmacieDeGarde) {
      params.append('onDuty', 'true');
    }
    
    window.location.hash = `/search?${params.toString()}`;
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (!showSuggestions || filteredSuggestions.length === 0) {
      if (e.key === 'Enter') {
        handleSearch();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => 
        prev < filteredSuggestions.length - 1 ? prev + 1 : prev
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => prev > 0 ? prev - 1 : -1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < filteredSuggestions.length) {
        const suggestion = filteredSuggestions[selectedIndex];
        if (searchType === "doctor") {
          setPractitionerName(suggestion.name);
        } else {
          setPharmacyName(suggestion.name);
        }
        setShowSuggestions(false);
        setSelectedIndex(-1);
      } else {
        handleSearch();
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
      setSelectedIndex(-1);
    }
  };

  const handleLocationKeyPress = (e: React.KeyboardEvent) => {
    if (!showLocationSuggestions || filteredLocationSuggestions.length === 0) {
      if (e.key === 'Enter') {
        handleSearch();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedLocationIndex(prev => 
        prev < filteredLocationSuggestions.length - 1 ? prev + 1 : prev
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedLocationIndex(prev => prev > 0 ? prev - 1 : -1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedLocationIndex >= 0 && selectedLocationIndex < filteredLocationSuggestions.length) {
        const suggestion = filteredLocationSuggestions[selectedLocationIndex];
        setLocation(suggestion.city);
        setLocationCoords({ lat: suggestion.lat, lon: suggestion.lon });
        setShowLocationSuggestions(false);
        setSelectedLocationIndex(-1);
      } else {
        handleSearch();
      }
    } else if (e.key === 'Escape') {
      setShowLocationSuggestions(false);
      setSelectedLocationIndex(-1);
    }
  };

  const handleSuggestionClick = (suggestion: any) => {
    if (searchType === "doctor") {
      setPractitionerName(suggestion.name);
    } else {
      setPharmacyName(suggestion.name);
    }
    setShowSuggestions(false);
    setSelectedIndex(-1);
  };

  const handleLocationSuggestionClick = (suggestion: LocationSuggestion) => {
    setLocation(suggestion.city);
    setLocationCoords({ lat: suggestion.lat, lon: suggestion.lon });
    setShowLocationSuggestions(false);
    setSelectedLocationIndex(-1);
  };

  const handleInputChange = (value: string) => {
    if (searchType === "doctor") {
      setPractitionerName(value);
    } else {
      setPharmacyName(value);
    }
    setShowSuggestions(true);
    setSelectedIndex(-1);
  };

  const handleLocationInputChange = (value: string) => {
    setLocation(value);
    setShowLocationSuggestions(true);
    setSelectedLocationIndex(-1);
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6">
      <div className="relative">
        <div className="bg-white rounded-full overflow-visible flex items-center gap-2 p-3" style={{ boxShadow: '0 2px 12px rgba(0, 0, 0, 0.08)' }}>
          <div className="flex gap-2">
            <button
              onClick={() => setSearchType("doctor")}
              className={`px-6 py-4 flex items-center justify-center gap-2 font-medium transition-all rounded-full whitespace-nowrap ${
                searchType === "doctor"
                  ? "text-teal-600 bg-teal-50"
                  : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
              }`}
            >
              <Stethoscope className="w-5 h-5" />
              <span>{t('search.doctor')}</span>
            </button>
            <button
              onClick={() => setSearchType("pharmacy")}
              className={`px-6 py-4 flex items-center justify-center gap-2 font-medium transition-all rounded-full whitespace-nowrap ${
                searchType === "pharmacy"
                  ? "text-teal-600 bg-teal-50"
                  : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
              }`}
            >
              <Building2 className="w-5 h-5" />
              <span>{t('search.pharmacy')}</span>
            </button>
          </div>

          <div className="w-1.5 h-1.5 rounded-full bg-gray-300" />

          <div className="flex-1 flex items-center gap-3 px-6 py-4 location-input-field min-w-0">
            <MapPin className="w-5 h-5 text-gray-400 flex-shrink-0" />
            <Input
              type="text"
              placeholder={t('search.cityOrRegion')}
              value={location}
              onChange={(e) => handleLocationInputChange(e.target.value)}
              onKeyDown={handleLocationKeyPress}
              onFocus={() => {
                setShowLocationSuggestions(true);
              }}
              className="border-0 bg-transparent p-0 h-auto focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-gray-400 flex-1 min-w-0"
              style={{ fontSize: '15px' }}
            />
          </div>

          <div className="w-1.5 h-1.5 rounded-full bg-gray-300" />

          <div className="flex-1 flex items-center gap-3 px-6 py-4 provider-input-field min-w-0">
            {searchType === "doctor" ? (
              <User className="w-5 h-5 text-gray-400 flex-shrink-0" />
            ) : (
              <Building2 className="w-5 h-5 text-gray-400 flex-shrink-0" />
            )}
            <Input
              type="text"
              placeholder={searchType === "doctor" ? t('search.findDoctorPlaceholder') : t('search.findPharmacyPlaceholder')}
              value={searchType === "doctor" ? practitionerName : pharmacyName}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleKeyPress}
              onFocus={() => {
                setShowSuggestions(true);
              }}
              className="border-0 bg-transparent p-0 h-auto focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-gray-400 flex-1 min-w-0"
              style={{ fontSize: '15px' }}
            />
          </div>

          <div className="w-1.5 h-1.5 rounded-full bg-gray-300" />

          <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                className="bg-white hover:bg-gray-50 border-gray-200 hover:border-gray-300 text-gray-700 px-6 py-4 rounded-full transition-all h-auto relative gap-2"
              >
                <ListFilter className="w-5 h-5" />
                <span>{t('search.filters')}</span>
                {activeFiltersCount > 0 && (
                  <Badge className="absolute -top-1 -right-1 bg-teal-600 hover:bg-teal-600 h-5 w-5 rounded-full p-0 flex items-center justify-center text-xs">
                    {activeFiltersCount}
                  </Badge>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto p-0">
              <div className="px-6 py-6 border-b border-gray-200">
                <div className="flex items-start justify-between">
                  <SheetHeader>
                    <SheetTitle className="text-2xl">{t('search.searchFilters')}</SheetTitle>
                    <SheetDescription className="text-base">
                      {t('search.refineSearch')}
                    </SheetDescription>
                  </SheetHeader>
                  {activeFiltersCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-gray-600 hover:text-gray-900 -mt-1 text-base"
                      onClick={() => {
                        setRadius([10]);
                        setOpenSaturday(false);
                        setPharmacieDeGarde(false);
                      }}
                    >
                      {t('search.clearFilters')}
                    </Button>
                  )}
                </div>
              </div>

              <div className="px-6 py-6 space-y-8">
                <div className="flex items-center justify-between bg-teal-50 px-5 py-4 rounded-lg">
                  <span className="text-base text-teal-900">Results found</span>
                  <Badge variant="secondary" className="bg-teal-600 text-white hover:bg-teal-600 text-base px-3 py-1">
                    {searchResults.length}
                  </Badge>
                </div>

                <div className="space-y-3">
                  <Label className="text-lg">Location Map</Label>
                  <div className="w-full rounded-lg border border-gray-200 overflow-hidden relative" style={{ height: '300px' }}>
                    {locationCoords ? (
                      <ProvidersMap
                        providers={searchResults}
                        centerLat={locationCoords.lat}
                        centerLon={locationCoords.lon}
                        radius={radius[0]}
                      />
                    ) : (
                      <>
                        <div className="absolute inset-0 bg-gradient-to-br from-teal-50 to-blue-50" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="text-center z-10">
                            <MapPin className="w-12 h-12 text-teal-600 mx-auto mb-2" />
                            <p className="text-gray-600 text-base">Enter a location to see results</p>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="radius" className="text-lg">{t('search.searchRadius')}</Label>
                    <Badge variant="outline" className="text-violet-600 border-violet-600 bg-violet-50 text-base px-3 py-1">
                      {radius[0]} {t('search.kilometers')}
                    </Badge>
                  </div>
                  <Slider
                    id="radius"
                    value={radius}
                    onValueChange={setRadius}
                    max={50}
                    step={1}
                    className="mt-2 [&_[data-slot=slider-range]]:bg-violet-600"
                  />
                  <div className="flex justify-between text-sm text-gray-500">
                    <span>0 km</span>
                    <span>50 km</span>
                  </div>
                </div>

                {searchType === "pharmacy" && (
                  <div className="space-y-4 pt-6 border-t border-gray-200">
                    <Label className="text-lg">Pharmacy Availability</Label>
                    
                    <div className="flex items-center space-x-3 p-4 rounded-lg hover:bg-gray-50 transition-colors">
                      <Checkbox
                        id="openSaturday"
                        checked={openSaturday}
                        onCheckedChange={(checked: boolean) => setOpenSaturday(checked)}
                        className="data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-600 h-5 w-5"
                      />
                      <Label
                        htmlFor="openSaturday"
                        className="flex-1 cursor-pointer text-base"
                      >
                        {t('search.openOnSaturday')}
                      </Label>
                    </div>

                    <div className="flex items-center space-x-3 p-4 rounded-lg hover:bg-gray-50 transition-colors">
                      <Checkbox
                        id="pharmacieDeGarde"
                        checked={pharmacieDeGarde}
                        onCheckedChange={(checked: boolean) => setPharmacieDeGarde(checked)}
                        className="data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-600 h-5 w-5"
                      />
                      <Label
                        htmlFor="pharmacieDeGarde"
                        className="flex-1 cursor-pointer text-base"
                      >
                        {t('search.pharmacyOnCall')}
                      </Label>
                    </div>
                  </div>
                )}

                {searchType === "doctor" && (
                  <div className="space-y-4 pt-6 border-t border-gray-200">
                    <Label className="text-lg">Doctor Availability</Label>
                    
                    <div className="flex items-center space-x-3 p-4 rounded-lg hover:bg-gray-50 transition-colors">
                      <Checkbox
                        id="openSaturday"
                        checked={openSaturday}
                        onCheckedChange={(checked: boolean) => setOpenSaturday(checked)}
                        className="data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-600 h-5 w-5"
                      />
                      <Label
                        htmlFor="openSaturday"
                        className="flex-1 cursor-pointer text-base"
                      >
                        {t('search.openOnSaturday')}
                      </Label>
                    </div>

                    <div className="flex items-center space-x-3 p-4 rounded-lg hover:bg-gray-50 transition-colors">
                      <Checkbox
                        id="pharmacieDeGarde"
                        checked={pharmacieDeGarde}
                        onCheckedChange={(checked: boolean) => setPharmacieDeGarde(checked)}
                        className="data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-600 h-5 w-5"
                      />
                      <Label
                        htmlFor="pharmacieDeGarde"
                        className="flex-1 cursor-pointer text-base"
                      >
                        {t('search.pharmacyOnCall')}
                      </Label>
                    </div>
                  </div>
                )}
              </div>

              <div className="px-6 py-6 border-t border-gray-200 bg-white">
                <SheetClose asChild>
                  <Button
                    onClick={handleSearch}
                    className="w-full bg-teal-600 hover:bg-teal-700 text-white h-14 text-base"
                  >
                    {t('search.applyFilters')}
                  </Button>
                </SheetClose>
              </div>
            </SheetContent>
          </Sheet>

          <Button
            onClick={handleSearch}
            className="bg-teal-600 hover:bg-teal-700 text-white px-7 py-4 rounded-full font-medium transition-all duration-300 h-auto gap-2 whitespace-nowrap ml-2"
          >
            <Search className="w-5 h-5" />
            <span>{t('search.searchButton')}</span>
          </Button>
        </div>

        {showSuggestions && (searchType === "doctor" ? practitionerName : pharmacyName).length >= 1 && (
          <div
            ref={suggestionRef}
            className="absolute left-0 right-0 top-full mt-2 mx-4 sm:mx-6 bg-white border border-gray-200 rounded-2xl overflow-hidden z-50"
            style={{ boxShadow: '0 4px 24px rgba(0, 0, 0, 0.12)' }}
          >
            {isLoadingProviders ? (
              <div className="py-8 px-6 text-center">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-teal-600 border-t-transparent"></div>
                <p className="text-gray-500 mt-3" style={{ fontSize: '14px' }}>Searching providers...</p>
              </div>
            ) : filteredSuggestions.length > 0 ? (
              <>
                <div className="py-2">
                  {filteredSuggestions.map((suggestion, index) => (
                    <div
                      key={index}
                      className={`flex items-center gap-4 px-6 py-4 cursor-pointer transition-all duration-200 ${
                        selectedIndex === index 
                          ? 'bg-teal-50 border-l-4 border-teal-600' 
                          : 'border-l-4 border-transparent hover:bg-gray-50'
                      }`}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => handleSuggestionClick(suggestion)}
                    >
                      <div className="flex items-center justify-center w-10 h-10 rounded-full bg-teal-50">
                        {searchType === "doctor" ? (
                          <User className="w-5 h-5 text-teal-600" />
                        ) : (
                          <Building2 className="w-5 h-5 text-teal-600" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`truncate ${selectedIndex === index ? 'text-teal-900' : 'text-gray-900'}`} style={{ fontSize: '15px' }}>
                          {suggestion.name}
                        </p>
                        <p className="text-gray-500 truncate" style={{ fontSize: '13px' }}>
                          {suggestion.specialty || suggestion.address || suggestion.city}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="px-6 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
                  <p className="text-gray-500" style={{ fontSize: '13px' }}>
                    {filteredSuggestions.length} result{filteredSuggestions.length !== 1 ? 's' : ''} found
                  </p>
                  <p className="text-gray-400" style={{ fontSize: '12px' }}>
                    ↑↓ Navigate • Enter to select • Esc to close
                  </p>
                </div>
              </>
            ) : (
              <div className="py-6 px-6 text-center">
                <Search className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500" style={{ fontSize: '14px' }}>No results found</p>
                <p className="text-gray-400 mt-1" style={{ fontSize: '13px' }}>Try a different search term</p>
              </div>
            )}
          </div>
        )}

        {showLocationSuggestions && location.length >= 1 && (
          <div
            ref={locationSuggestionRef}
            className="absolute left-0 right-0 top-full mt-2 mx-4 sm:mx-6 bg-white border border-gray-200 rounded-2xl overflow-hidden z-50"
            style={{ boxShadow: '0 4px 24px rgba(0, 0, 0, 0.12)' }}
          >
            {isLoadingLocations ? (
              <div className="py-8 px-6 text-center">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-teal-600 border-t-transparent"></div>
                <p className="text-gray-500 mt-3" style={{ fontSize: '14px' }}>Finding locations...</p>
              </div>
            ) : filteredLocationSuggestions.length > 0 ? (
              <>
                <div className="py-2">
                  {filteredLocationSuggestions.map((suggestion, index) => (
                    <div
                      key={index}
                      className={`flex items-center gap-4 px-6 py-4 cursor-pointer transition-all duration-200 ${
                        selectedLocationIndex === index 
                          ? 'bg-teal-50 border-l-4 border-teal-600' 
                          : 'border-l-4 border-transparent hover:bg-gray-50'
                      }`}
                      onMouseEnter={() => setSelectedLocationIndex(index)}
                      onClick={() => handleLocationSuggestionClick(suggestion)}
                    >
                      <div className="flex items-center justify-center w-10 h-10 rounded-full bg-teal-50">
                        <MapPin className="w-5 h-5 text-teal-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`truncate ${selectedLocationIndex === index ? 'text-teal-900' : 'text-gray-900'}`} style={{ fontSize: '15px' }}>
                          {suggestion.city}
                        </p>
                        <p className="text-gray-500 truncate" style={{ fontSize: '13px' }}>
                          {suggestion.region}, {suggestion.country}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="px-6 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
                  <p className="text-gray-500" style={{ fontSize: '13px' }}>
                    {filteredLocationSuggestions.length} result{filteredLocationSuggestions.length !== 1 ? 's' : ''} found
                  </p>
                  <p className="text-gray-400" style={{ fontSize: '12px' }}>
                    ↑↓ Navigate • Enter to select • Esc to close
                  </p>
                </div>
              </>
            ) : (
              <div className="py-6 px-6 text-center">
                <MapPin className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500" style={{ fontSize: '14px' }}>No locations found</p>
                <p className="text-gray-400 mt-1" style={{ fontSize: '13px' }}>Try a different search term</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
