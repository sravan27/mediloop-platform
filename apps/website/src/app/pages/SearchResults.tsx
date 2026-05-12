import { useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Header } from "../components/Header";
import { Footer } from "../components/Footer";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Slider } from "../components/ui/slider";
import { Label } from "../components/ui/label";
import { Checkbox } from "../components/ui/checkbox";
import { MapPin, Phone, Clock, Star, Calendar, ArrowLeft, ListFilter, Map as MapIcon, List, Stethoscope, Building2, UserPlus, Link2, ArrowRight, X, Mail, Globe } from "lucide-react";
import { projectId, publicAnonKey } from "../utils/supabase/info";
import { ProvidersMap } from "../components/ProvidersMap";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";

interface SearchResult {
  id: string;
  name: string;
  specialty?: string;
  address: string;
  city: string;
  phone?: string;
  rating?: number;
  reviewCount?: number;
  distance?: number;
  openNow?: boolean;
  lat: number;
  lon: number;
  type: "doctor" | "pharmacy";
  isTenant: boolean; // Whether the provider is already registered in Mediloop
  verified: boolean;
}

export function SearchResults() {
  const [searchParams] = useSearchParams();
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [showFilters, setShowFilters] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<SearchResult | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  
  // Get search params
  const searchType = (searchParams.get("type") || "doctor") as "doctor" | "pharmacy";
  const country = searchParams.get("country") || "";
  const query = searchParams.get("q") || "";
  const location = searchParams.get("location") || "";
  const lat = searchParams.get("lat");
  const lon = searchParams.get("lon");
  const initialRadius = parseInt(searchParams.get("radius") || "10");
  const initialOpenSaturday = searchParams.get("openSaturday") === "true";
  const initialOnDuty = searchParams.get("onDuty") === "true";
  
  // Filter states
  const [radius, setRadius] = useState([initialRadius]);
  const [openSaturday, setOpenSaturday] = useState(initialOpenSaturday);
  const [onDuty, setOnDuty] = useState(initialOnDuty);
  
  // Fetch search results
  useEffect(() => {
    const abortController = new AbortController();
    
    const fetchResults = async () => {
      setIsLoading(true);
      try {
        const params = new URLSearchParams({
          type: searchType,
          country: country,
        });
        
        if (query) params.append("q", query);
        if (location) params.append("location", location);
        if (lat) params.append("lat", lat);
        if (lon) params.append("lon", lon);
        params.append("radius", radius[0].toString());
        if (openSaturday) params.append("openSaturday", "true");
        if (onDuty) params.append("onDuty", "true");
        
        const url = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/providers/search?${params}`;
        console.log("Fetching search results:", url);
        
        const response = await fetch(url, {
          headers: {
            Authorization: `Bearer ${publicAnonKey}`,
          },
          signal: abortController.signal
        });
        
        if (abortController.signal.aborted) {
          return;
        }
        
        const data = await response.json();
        
        if (abortController.signal.aborted) {
          return;
        }
        
        console.log("Search results:", data);
        
        setResults(data.results || []);
      } catch (error: any) {
        if (error.name === 'AbortError') {
          return;
        }
        console.error("Error fetching search results:", error);
        setResults([]);
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    };
    
    fetchResults();
    
    return () => {
      abortController.abort();
    };
  }, [searchType, country, query, location, lat, lon, radius, openSaturday, onDuty]);
  
  const activeFiltersCount = (openSaturday ? 1 : 0) + (onDuty ? 1 : 0) + (radius[0] !== 10 ? 1 : 0);
  
  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      
      {/* Hero Section with Search Summary */}
      <div className="bg-gradient-to-br from-teal-500 via-teal-600 to-cyan-600 text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Link to="/" className="inline-flex items-center gap-2 text-white/90 hover:text-white mb-4 transition-colors">
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
          
          <div className="mt-4">
            <h1 className="text-4xl lg:text-5xl mb-4">
              Search Results
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-lg">
              <Badge className="bg-white/20 hover:bg-white/30 text-white border-white/30 px-4 py-2 text-base">
                {searchType === "doctor" ? <Stethoscope className="w-4 h-4 mr-2" /> : <Building2 className="w-4 h-4 mr-2" />}
                {searchType === "doctor" ? "Doctor" : "Pharmacy"}
              </Badge>
              {location && (
                <Badge className="bg-white/20 hover:bg-white/30 text-white border-white/30 px-4 py-2 text-base">
                  <MapPin className="w-4 h-4 mr-2" />
                  {location}
                </Badge>
              )}
              {query && (
                <Badge className="bg-white/20 hover:bg-white/30 text-white border-white/30 px-4 py-2 text-base">
                  "{query}"
                </Badge>
              )}
              <Badge className="bg-white/20 hover:bg-white/30 text-white border-white/30 px-4 py-2 text-base">
                Within {radius[0]} km
              </Badge>
            </div>
          </div>
        </div>
      </div>
      
      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Filters Sidebar - Desktop */}
          <div className="hidden lg:block lg:w-80 flex-shrink-0">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sticky top-24">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl text-gray-900">Filters</h2>
                {activeFiltersCount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-gray-600 hover:text-gray-900"
                    onClick={() => {
                      setRadius([10]);
                      setOpenSaturday(false);
                      setOnDuty(false);
                    }}
                  >
                    Clear all
                  </Button>
                )}
              </div>
              
              <div className="space-y-6">
                {/* Radius Slider */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="radius">Search Radius</Label>
                    <Badge variant="outline" className="text-violet-600 border-violet-600 bg-violet-50">
                      {radius[0]} km
                    </Badge>
                  </div>
                  <Slider
                    id="radius"
                    value={radius}
                    onValueChange={setRadius}
                    max={50}
                    step={1}
                    className="[&_[data-slot=slider-range]]:bg-violet-600"
                  />
                  <div className="flex justify-between text-sm text-gray-500">
                    <span>0 km</span>
                    <span>50 km</span>
                  </div>
                </div>
                
                {/* Availability Filters */}
                <div className="space-y-3 pt-6 border-t border-gray-200">
                  <Label>Availability</Label>
                  
                  <div className="flex items-center space-x-3 p-3 rounded-lg hover:bg-gray-50 transition-colors">
                    <Checkbox
                      id="openSaturday"
                      checked={openSaturday}
                      onCheckedChange={(checked: boolean) => setOpenSaturday(checked)}
                      className="data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-600"
                    />
                    <Label htmlFor="openSaturday" className="flex-1 cursor-pointer">
                      {searchType === "pharmacy" ? "Open on Saturday" : "Available on Saturday"}
                    </Label>
                  </div>
                  
                  <div className="flex items-center space-x-3 p-3 rounded-lg hover:bg-gray-50 transition-colors">
                    <Checkbox
                      id="onDuty"
                      checked={onDuty}
                      onCheckedChange={(checked: boolean) => setOnDuty(checked)}
                      className="data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-600"
                    />
                    <Label htmlFor="onDuty" className="flex-1 cursor-pointer">
                      {searchType === "pharmacy" ? "Pharmacie de Garde" : "On-duty / Emergency"}
                    </Label>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          {/* Results Section */}
          <div className="flex-1">
            {/* Results Header */}
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="text-gray-600">
                  {isLoading ? (
                    "Searching..."
                  ) : (
                    <>
                      Found <span className="text-teal-600">{results.length}</span> {searchType === "doctor" ? "doctor" : "pharmacy"}{results.length !== 1 ? "s" : ""}
                    </>
                  )}
                </p>
              </div>
              
              <div className="flex items-center gap-2">
                {/* Mobile Filters Button */}
                <Button
                  variant="outline"
                  className="lg:hidden"
                  onClick={() => setShowFilters(!showFilters)}
                >
                  <ListFilter className="w-4 h-4 mr-2" />
                  Filters
                  {activeFiltersCount > 0 && (
                    <Badge className="ml-2 bg-teal-600 hover:bg-teal-600 h-5 w-5 rounded-full p-0 flex items-center justify-center text-xs">
                      {activeFiltersCount}
                    </Badge>
                  )}
                </Button>
                
                {/* View Toggle */}
                <div className="hidden sm:flex items-center gap-1 bg-white border border-gray-200 rounded-lg p-1">
                  <Button
                    variant={viewMode === "list" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setViewMode("list")}
                    className={viewMode === "list" ? "bg-teal-600 hover:bg-teal-700" : ""}
                  >
                    <List className="w-4 h-4" />
                  </Button>
                  <Button
                    variant={viewMode === "map" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setViewMode("map")}
                    className={viewMode === "map" ? "bg-teal-600 hover:bg-teal-700" : ""}
                  >
                    <MapIcon className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
            
            {/* Mobile Filters */}
            {showFilters && (
              <div className="lg:hidden bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl text-gray-900">Filters</h2>
                  {activeFiltersCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-gray-600 hover:text-gray-900"
                      onClick={() => {
                        setRadius([10]);
                        setOpenSaturday(false);
                        setOnDuty(false);
                      }}
                    >
                      Clear all
                    </Button>
                  )}
                </div>
                
                <div className="space-y-6">
                  {/* Radius Slider */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="radius-mobile">Search Radius</Label>
                      <Badge variant="outline" className="text-violet-600 border-violet-600 bg-violet-50">
                        {radius[0]} km
                      </Badge>
                    </div>
                    <Slider
                      id="radius-mobile"
                      value={radius}
                      onValueChange={setRadius}
                      max={50}
                      step={1}
                      className="[&_[data-slot=slider-range]]:bg-violet-600"
                    />
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>0 km</span>
                      <span>50 km</span>
                    </div>
                  </div>
                  
                  {/* Availability Filters */}
                  <div className="space-y-3 pt-6 border-t border-gray-200">
                    <Label>Availability</Label>
                    
                    <div className="flex items-center space-x-3 p-3 rounded-lg hover:bg-gray-50 transition-colors">
                      <Checkbox
                        id="openSaturday-mobile"
                        checked={openSaturday}
                        onCheckedChange={(checked: boolean) => setOpenSaturday(checked)}
                        className="data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-600"
                      />
                      <Label htmlFor="openSaturday-mobile" className="flex-1 cursor-pointer">
                        {searchType === "pharmacy" ? "Open on Saturday" : "Available on Saturday"}
                      </Label>
                    </div>
                    
                    <div className="flex items-center space-x-3 p-3 rounded-lg hover:bg-gray-50 transition-colors">
                      <Checkbox
                        id="onDuty-mobile"
                        checked={onDuty}
                        onCheckedChange={(checked: boolean) => setOnDuty(checked)}
                        className="data-[state=checked]:bg-teal-600 data-[state=checked]:border-teal-600"
                      />
                      <Label htmlFor="onDuty-mobile" className="flex-1 cursor-pointer">
                        {searchType === "pharmacy" ? "Pharmacie de Garde" : "On-duty / Emergency"}
                      </Label>
                    </div>
                  </div>
                </div>
              </div>
            )}
            
            {/* Results List */}
            {viewMode === "list" ? (
              <div className="space-y-4">
                {isLoading ? (
                  // Loading skeleton
                  Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 animate-pulse">
                      <div className="flex gap-4">
                        <div className="w-16 h-16 bg-gray-200 rounded-xl flex-shrink-0" />
                        <div className="flex-1 space-y-3">
                          <div className="h-6 bg-gray-200 rounded w-1/3" />
                          <div className="h-4 bg-gray-200 rounded w-1/2" />
                          <div className="h-4 bg-gray-200 rounded w-2/3" />
                        </div>
                      </div>
                    </div>
                  ))
                ) : results.length > 0 ? (
                  results.map((result) => (
                    <div key={result.id} className="relative group">
                      <div className="relative bg-white rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-lg hover:shadow-2xl transition-all duration-500 hover:-translate-y-2 border border-gray-100">
                        {/* Header with Icon and Distance */}
                        <div className="flex items-start justify-between mb-4 sm:mb-6">
                          <div className={`w-14 h-14 sm:w-16 sm:h-16 bg-gradient-to-r ${searchType === "doctor" ? "from-teal-500 to-cyan-600" : "from-purple-500 to-pink-500"} rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0`}>
                            {searchType === "doctor" ? (
                              <Stethoscope className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
                            ) : (
                              <Building2 className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
                            )}
                          </div>
                          {result.distance && (
                            <div className="text-right">
                              <div className={`text-3xl sm:text-4xl font-bold bg-gradient-to-r ${searchType === "doctor" ? "from-teal-500 to-cyan-600" : "from-purple-500 to-pink-500"} bg-clip-text text-transparent`}>
                                {result.distance.toFixed(1)}
                              </div>
                              <div className="text-sm text-gray-500 mt-1">km away</div>
                            </div>
                          )}
                        </div>

                        {/* Content */}
                        <div className="space-y-4 sm:space-y-6">
                          {/* Title and Specialty */}
                          <div>
                            <h3 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">
                              {result.name}
                            </h3>
                            {result.specialty && (
                              <p className={`font-medium ${searchType === "doctor" ? "text-teal-600" : "text-purple-600"}`}>
                                {result.specialty}
                              </p>
                            )}
                          </div>

                          {/* Details Section */}
                          <div className="space-y-3">
                            <div className="flex items-start gap-3 text-gray-600">
                              <MapPin className="w-5 h-5 mt-0.5 flex-shrink-0" />
                              <span className="text-sm sm:text-base leading-relaxed">{result.address}, {result.city}</span>
                            </div>
                            {result.phone && (
                              <div className="flex items-center gap-3 text-gray-600">
                                <Phone className="w-5 h-5 flex-shrink-0" />
                                <span className="text-sm sm:text-base">{result.phone}</span>
                              </div>
                            )}
                            {result.rating && (
                              <div className="flex items-center gap-3">
                                <div className="flex items-center bg-yellow-50 px-3 py-1.5 rounded-lg">
                                  <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                                  <span className="ml-1.5 text-sm sm:text-base font-semibold text-gray-900">{result.rating.toFixed(1)}</span>
                                  {result.reviewCount && (
                                    <span className="ml-2 text-sm text-gray-500">({result.reviewCount})</span>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Status Badges */}
                          <div className="flex flex-wrap gap-2">
                            {result.openNow && (
                              <div className="flex items-center gap-1.5 bg-green-50 text-green-700 px-3 py-1.5 rounded-lg border border-green-200">
                                <Clock className="w-4 h-4" />
                                <span className="text-sm font-medium">Open Now</span>
                              </div>
                            )}
                            {result.isTenant && (
                              <div className={`flex items-center gap-1.5 ${searchType === "doctor" ? "bg-teal-50 text-teal-700 border-teal-200" : "bg-purple-50 text-purple-700 border-purple-200"} px-3 py-1.5 rounded-lg border`}>
                                <Link2 className="w-4 h-4" />
                                <span className="text-sm font-medium">On Mediloop</span>
                              </div>
                            )}
                          </div>

                          {/* Action Buttons */}
                          <div className="flex flex-wrap gap-3 pt-2">
                            {result.isTenant ? (
                              <Button className={`bg-gradient-to-r ${searchType === "doctor" ? "from-teal-500 to-cyan-600" : "from-purple-500 to-pink-500"} hover:opacity-90 text-white rounded-xl group-hover:shadow-lg transition-all duration-300 text-sm sm:text-base`}>
                                <Link2 className="w-4 h-4 mr-2" />
                                Connect
                                <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                              </Button>
                            ) : (
                              <Button className={`bg-gradient-to-r ${searchType === "doctor" ? "from-purple-500 to-pink-500" : "from-teal-500 to-cyan-600"} hover:opacity-90 text-white rounded-xl group-hover:shadow-lg transition-all duration-300 text-sm sm:text-base`}>
                                <UserPlus className="w-4 h-4 mr-2" />
                                Invite
                                <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                              </Button>
                            )}
                            <Button variant="outline" className="border-gray-300 hover:bg-gray-50 rounded-xl text-sm sm:text-base" onClick={() => {
                              setSelectedProvider(result);
                              setIsDetailsOpen(true);
                            }}>
                              View Details
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-12 text-center">
                    <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      {searchType === "doctor" ? (
                        <Stethoscope className="w-8 h-8 text-gray-400" />
                      ) : (
                        <Building2 className="w-8 h-8 text-gray-400" />
                      )}
                    </div>
                    <h3 className="text-xl text-gray-900 mb-2">No results found</h3>
                    <p className="text-gray-600 mb-6">
                      Try adjusting your filters or search criteria
                    </p>
                    <Link to="/">
                      <Button variant="outline">
                        Back to Search
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              // Map view
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden" style={{ height: '600px' }}>
                {results.length > 0 ? (
                  <ProvidersMap
                    providers={results}
                    centerLat={lat ? parseFloat(lat) : undefined}
                    centerLon={lon ? parseFloat(lon) : undefined}
                    radius={radius[0]}
                  />
                ) : (
                  <div className="p-12 text-center flex flex-col items-center justify-center h-full">
                    <div className="w-20 h-20 bg-teal-100 rounded-full flex items-center justify-center mb-6">
                      <MapIcon className="w-10 h-10 text-teal-600" />
                    </div>
                    <h3 className="text-2xl text-gray-900 mb-2">No Locations to Display</h3>
                    <p className="text-gray-600">
                      Try adjusting your filters to find providers in your area.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      
      {/* Provider Details Dialog */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selectedProvider && (
            <>
              <DialogHeader>
                <div className="flex items-start gap-4 mb-4">
                  <div className={`w-16 h-16 bg-gradient-to-r ${selectedProvider.type === "doctor" ? "from-teal-500 to-cyan-600" : "from-purple-500 to-pink-500"} rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0`}>
                    {selectedProvider.type === "doctor" ? (
                      <Stethoscope className="w-8 h-8 text-white" />
                    ) : (
                      <Building2 className="w-8 h-8 text-white" />
                    )}
                  </div>
                  <div className="flex-1">
                    <DialogTitle className="text-2xl mb-2">{selectedProvider.name}</DialogTitle>
                    <DialogDescription className="sr-only">
                      Detailed information about {selectedProvider.name}
                    </DialogDescription>
                    {selectedProvider.specialty && (
                      <p className={`${selectedProvider.type === "doctor" ? "text-teal-600" : "text-purple-600"} font-medium`}>
                        {selectedProvider.specialty}
                      </p>
                    )}
                  </div>
                </div>
              </DialogHeader>
              
              <div className="space-y-6 mt-6">
                {/* Status Badges */}
                <div className="flex flex-wrap gap-2">
                  {selectedProvider.isTenant && (
                    <Badge className={`${selectedProvider.type === "doctor" ? "bg-teal-50 text-teal-700 border-teal-200" : "bg-purple-50 text-purple-700 border-purple-200"}`}>
                      <Link2 className="w-4 h-4 mr-1" />
                      On Mediloop
                    </Badge>
                  )}
                  {selectedProvider.verified && (
                    <Badge className="bg-blue-50 text-blue-700 border-blue-200">
                      ✓ Verified
                    </Badge>
                  )}
                  {selectedProvider.openNow && (
                    <Badge className="bg-green-50 text-green-700 border-green-200">
                      <Clock className="w-4 h-4 mr-1" />
                      Open Now
                    </Badge>
                  )}
                  {selectedProvider.distance && (
                    <Badge variant="outline">
                      {selectedProvider.distance.toFixed(1)} km away
                    </Badge>
                  )}
                </div>

                {/* Contact Information */}
                <div className="space-y-4 border-t border-gray-200 pt-6">
                  <h3 className="font-semibold text-gray-900">Contact Information</h3>
                  
                  <div className="space-y-3">
                    <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                      <MapPin className="w-5 h-5 text-gray-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-sm text-gray-500 mb-1">Address</p>
                        <p className="text-gray-900">{selectedProvider.address}</p>
                        <p className="text-gray-900">{selectedProvider.city}</p>
                      </div>
                    </div>

                    {selectedProvider.phone && (
                      <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                        <Phone className="w-5 h-5 text-gray-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm text-gray-500 mb-1">Phone</p>
                          <a href={`tel:${selectedProvider.phone}`} className="text-gray-900 hover:text-teal-600 transition-colors">
                            {selectedProvider.phone}
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Rating */}
                {selectedProvider.rating && (
                  <div className="border-t border-gray-200 pt-6">
                    <h3 className="font-semibold text-gray-900 mb-4">Rating & Reviews</h3>
                    <div className="flex items-center gap-4 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                      <div className="flex items-center gap-2">
                        <Star className="w-8 h-8 text-yellow-500 fill-yellow-500" />
                        <div>
                          <div className="text-2xl font-bold text-gray-900">{selectedProvider.rating.toFixed(1)}</div>
                          {selectedProvider.reviewCount && (
                            <p className="text-sm text-gray-600">{selectedProvider.reviewCount} reviews</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Map Preview */}
                <div className="border-t border-gray-200 pt-6">
                  <h3 className="font-semibold text-gray-900 mb-4">Location</h3>
                  <div className="w-full rounded-lg border border-gray-200 overflow-hidden" style={{ height: '300px' }}>
                    <ProvidersMap
                      providers={[selectedProvider]}
                      centerLat={selectedProvider.lat}
                      centerLon={selectedProvider.lon}
                      radius={2}
                    />
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="border-t border-gray-200 pt-6 flex flex-wrap gap-3">
                  {selectedProvider.isTenant ? (
                    <Button className={`flex-1 bg-gradient-to-r ${selectedProvider.type === "doctor" ? "from-teal-500 to-cyan-600" : "from-purple-500 to-pink-500"} hover:opacity-90 text-white`}>
                      <Link2 className="w-4 h-4 mr-2" />
                      Connect on Mediloop
                    </Button>
                  ) : (
                    <Button className={`flex-1 bg-gradient-to-r ${selectedProvider.type === "doctor" ? "from-purple-500 to-pink-500" : "from-teal-500 to-cyan-600"} hover:opacity-90 text-white`}>
                      <UserPlus className="w-4 h-4 mr-2" />
                      Invite to Mediloop
                    </Button>
                  )}
                  <Button variant="outline" className="flex-1" onClick={() => {
                    window.open(`https://www.google.com/maps/dir/?api=1&destination=${selectedProvider.lat},${selectedProvider.lon}`, '_blank');
                  }}>
                    <MapPin className="w-4 h-4 mr-2" />
                    Get Directions
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      
      <Footer />
    </div>
  );
}

export default SearchResults;