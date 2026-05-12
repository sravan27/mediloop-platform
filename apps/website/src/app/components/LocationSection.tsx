import { MapPin, Phone, Mail, Clock, Navigation, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { ScrollArea } from "./ui/scroll-area";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { toast } from "sonner";

export function LocationSection() {
  const mapRef = useRef<HTMLDivElement>(null);
  const [showDirections, setShowDirections] = useState(false);
  const [showLocationDialog, setShowLocationDialog] = useState(false);
  const [showLocationHelpDialog, setShowLocationHelpDialog] = useState(false);
  const [startAddress, setStartAddress] = useState("");
  const [startCoords, setStartCoords] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (!mapRef.current) return;

    let map: any = null;
    let leafletLoaded = false;
    let routingControl: any = null;

    // Dynamically import Leaflet and its CSS
    Promise.all([
      import('leaflet'),
      // Inject Leaflet CSS dynamically
      new Promise((resolve) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        link.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
        link.crossOrigin = '';
        link.onload = () => resolve(true);
        document.head.appendChild(link);
      }),
      // Inject Leaflet Routing Machine CSS
      new Promise((resolve) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet-routing-machine@3.2.12/dist/leaflet-routing-machine.css';
        link.onload = () => resolve(true);
        document.head.appendChild(link);
      })
    ]).then(async ([L]) => {
      if (!mapRef.current || leafletLoaded) return;
      leafletLoaded = true;
      
      // Clear any existing map
      mapRef.current.innerHTML = '';

      map = L.map(mapRef.current).setView([37.7749, -122.4194], 13);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(map);

      // Custom marker
      const customIcon = L.divIcon({
        className: 'custom-marker',
        html: '<div style="background: rgb(20, 184, 166); width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(20, 184, 166, 0.4); border: 3px solid white;"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg></div>',
        iconSize: [40, 40],
        iconAnchor: [20, 40],
      });

      const marker = L.marker([37.7749, -122.4194], { icon: customIcon })
        .addTo(map)
        .bindPopup('<div style="text-align: center; font-family: system-ui; padding: 4px;"><strong style="color: rgb(20, 184, 166); font-size: 14px;">Mediloop Headquarters</strong><br/><span style="color: #6b7280; font-size: 12px;">San Francisco, CA</span></div>');

      // Add routing functionality
      if (showDirections && startCoords) {
        try {
          // Dynamically load routing machine script
          const script = document.createElement('script');
          script.src = 'https://unpkg.com/leaflet-routing-machine@3.2.12/dist/leaflet-routing-machine.js';
          script.onload = () => {
            // @ts-ignore
            if (window.L && window.L.Routing) {
              // @ts-ignore
              routingControl = window.L.Routing.control({
                waypoints: [
                  L.latLng(startCoords.lat, startCoords.lng),
                  L.latLng(37.7749, -122.4194)
                ],
                routeWhileDragging: true,
                showAlternatives: false,
                lineOptions: {
                  styles: [{ color: '#14B8A6', weight: 5, opacity: 0.7 }]
                },
                createMarker: function(i: number, waypoint: any, n: number) {
                  if (i === 0) {
                    return L.marker(waypoint.latLng, {
                      icon: L.divIcon({
                        className: 'custom-marker',
                        html: '<div style="background: rgb(59, 130, 246); width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4); border: 3px solid white;"><svg width="16" height="16" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2"><circle cx="12" cy="12" r="3"></circle></svg></div>',
                        iconSize: [30, 30],
                        iconAnchor: [15, 30],
                      })
                    });
                  }
                  return marker;
                }
              }).addTo(map);
              
              // Fit bounds to show the entire route
              map.fitBounds([
                [startCoords.lat, startCoords.lng],
                [37.7749, -122.4194]
              ], { padding: [50, 50] });
            }
          };
          document.head.appendChild(script);
        } catch (error) {
          console.error('Error setting up routing:', error);
        }
      }
    }).catch((error) => {
      console.error('Error loading map:', error);
    });

    // Cleanup
    return () => {
      if (routingControl && map) {
        try {
          map.removeControl(routingControl);
        } catch (e) {
          console.error('Error removing routing control:', e);
        }
      }
      if (map) {
        try {
          map.remove();
        } catch (e) {
          console.error('Error removing map:', e);
        }
      }
    };
  }, [showDirections, startCoords]);

  const handleUseMyLocation = async () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser. Please enter an address manually.', { duration: 5000 });
      return;
    }

    // Check if Permissions API is available
    if (navigator.permissions) {
      try {
        const result = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        
        if (result.state === 'denied') {
          setShowLocationHelpDialog(true);
          return;
        }
      } catch (err) {
        // Permissions API might not support geolocation query in some browsers
        console.log('Permissions API not fully supported, proceeding with location request');
      }
    }

    // Show loading toast
    toast.loading("Requesting your location...", { id: "geolocation" });
    
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setStartCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
        setStartAddress("My Current Location");
        setShowDirections(true);
        setShowLocationDialog(false);
        
        // Success toast
        toast.success("Location found! Showing directions...", { id: "geolocation" });
      },
      (error) => {
        // Handle specific geolocation errors with user-friendly messages
        let errorMessage = "Unable to get your location";
        
        if (error.code === 1) {
          // PERMISSION_DENIED - Show help dialog instead of toast
          toast.dismiss("geolocation");
          setShowLocationHelpDialog(true);
          return;
        } else if (error.code === 2) {
          // POSITION_UNAVAILABLE
          errorMessage = "Location unavailable. Please check your device's location settings.";
        } else if (error.code === 3) {
          // TIMEOUT
          errorMessage = "Location request timed out. Please try again.";
        }
        
        // Dismiss loading toast and show error
        toast.error(errorMessage, { id: "geolocation", duration: 7000 });
        
        // Keep dialog open so user can enter address manually
      },
      { 
        timeout: 10000,
        enableHighAccuracy: false,
        maximumAge: 30000
      }
    );
  };

  const handleAddressSubmit = async () => {
    if (!startAddress.trim()) {
      alert('Please enter an address');
      return;
    }

    // Use OpenStreetMap Nominatim API for geocoding
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(startAddress)}`
      );
      const data = await response.json();

      if (data && data.length > 0) {
        setStartCoords({
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon)
        });
        setShowDirections(true);
        setShowLocationDialog(false);
      } else {
        alert('Address not found. Please try a different address.');
      }
    } catch (error) {
      console.error('Error geocoding address:', error);
      alert('Error finding address. Please try again.');
    }
  };

  const handleGetDirectionsClick = () => {
    if (showDirections) {
      // Hide directions
      setShowDirections(false);
      setStartCoords(null);
      setStartAddress("");
    } else {
      // Show dialog to get location
      setShowLocationDialog(true);
    }
  };

  return (
    <section className="py-24 bg-gradient-to-br from-gray-50 via-white to-gray-100 relative z-0">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-16">
          <div className="inline-flex items-center space-x-2 bg-teal-100 text-teal-700 rounded-full px-4 py-2 mb-6">
            <MapPin className="w-4 h-4" />
            <span className="text-sm">Visit Us</span>
          </div>
          <h2 className="text-4xl lg:text-5xl mb-6">
            Our Location
          </h2>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            Come visit our headquarters or get in touch with us. We're here to help you with all your healthcare needs.
          </p>
        </div>

        {/* Unified Location Card */}
        <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden relative z-10">
          <div className="grid lg:grid-cols-5 gap-0 lg:h-[600px]">
            
            {/* Map - Takes 3 columns and full height */}
            <div className="lg:col-span-3 order-2 lg:order-1">
              <div 
                ref={mapRef} 
                className="w-full h-96 lg:h-full"
                style={{ minHeight: '384px' }}
              ></div>
            </div>

            {/* All Information - Takes 2 columns */}
            <div className="lg:col-span-2 order-1 lg:order-2 bg-gradient-to-br from-gray-50 to-white overflow-hidden">
              <ScrollArea className="h-96 lg:h-[600px]">
                <div className="p-8 lg:p-10">
              
              {/* Office Picture */}
              <div className="mb-6">
                <ImageWithFallback 
                  src="https://images.unsplash.com/photo-1762075314731-43d62a33c1f8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtb2Rlcm4lMjBoZWFsdGhjYXJlJTIwb2ZmaWNlJTIwYnVpbGRpbmd8ZW58MXx8fHwxNzYyMjEzNDM1fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
                  alt="Mediloop Office Building"
                  className="w-full h-32 object-cover rounded-2xl"
                />
              </div>

              {/* Address */}
              <div className="mb-5">
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-teal-100 rounded-xl flex-shrink-0">
                    <MapPin className="w-6 h-6 text-teal-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg mb-3 text-gray-900">Our Address</h3>
                    <p className="text-gray-700">Mediloop Headquarters</p>
                    <p className="text-gray-600">123 Healthcare Avenue</p>
                    <p className="text-gray-600">San Francisco, CA 94102</p>
                    <p className="text-gray-600">United States</p>
                  </div>
                </div>
              </div>

              {/* Get Directions Button */}
              <div className="mb-6">
                <Button 
                  onClick={handleGetDirectionsClick}
                  className={`w-full ${showDirections ? 'bg-blue-600 hover:bg-blue-700' : 'bg-teal-600 hover:bg-teal-700'} text-white rounded-xl py-5`}
                >
                  <Navigation className="w-5 h-5 mr-2" />
                  {showDirections ? 'Hide Directions' : 'Get Directions'}
                </Button>
                {showDirections && startAddress && (
                  <p className="text-xs text-gray-500 mt-2 text-center">
                    From: {startAddress}
                  </p>
                )}
              </div>

              {/* Divider */}
              <div className="h-px bg-gray-200 mb-6"></div>

              {/* Contact Information */}
              <div className="mb-6">
                <div className="flex items-start gap-4 mb-4">
                  <div className="p-3 bg-teal-100 rounded-xl flex-shrink-0">
                    <Phone className="w-6 h-6 text-teal-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg mb-4 text-gray-900">Contact Information</h3>
                    
                    <div className="space-y-4">
                      {/* Phone */}
                      <a href="tel:+15551234567" className="flex items-center gap-3 text-gray-700 hover:text-teal-600 transition-colors group">
                        <div className="p-2 bg-gray-100 rounded-lg group-hover:bg-teal-100 transition-colors flex-shrink-0">
                          <Phone className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">Phone</p>
                          <p className="text-sm">+1 (555) 123-4567</p>
                        </div>
                      </a>

                      {/* Email */}
                      <a href="mailto:support@mediloop.com" className="flex items-center gap-3 text-gray-700 hover:text-teal-600 transition-colors group">
                        <div className="p-2 bg-gray-100 rounded-lg group-hover:bg-teal-100 transition-colors flex-shrink-0">
                          <Mail className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">Email</p>
                          <p className="text-sm">support@mediloop.com</p>
                        </div>
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Divider */}
              <div className="h-px bg-gray-200 mb-6"></div>

              {/* Office Hours */}
              <div className="pb-4">
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-teal-600 rounded-xl flex-shrink-0">
                    <Clock className="w-6 h-6 text-white" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg mb-4 text-gray-900">Office Hours</h3>
                    <div className="space-y-2.5 text-sm">
                      <div className="flex justify-between gap-4">
                        <span className="text-gray-600">Monday - Friday</span>
                        <span className="text-gray-900">9:00 AM - 6:00 PM</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-gray-600">Saturday</span>
                        <span className="text-gray-900">10:00 AM - 4:00 PM</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-gray-600">Sunday</span>
                        <span className="text-gray-900">Closed</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

                </div>
              </ScrollArea>
            </div>
          </div>
        </div>
      </div>

      {/* Location Input Dialog */}
      <Dialog open={showLocationDialog} onOpenChange={setShowLocationDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Get Directions</DialogTitle>
            <DialogDescription>
              Choose your starting location to get directions to our office.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* Use My Location Button */}
            <Button
              onClick={handleUseMyLocation}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white rounded-xl py-6"
            >
              <Navigation className="w-5 h-5 mr-2" />
              Use My Current Location
            </Button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-gray-500">Or</span>
              </div>
            </div>

            {/* Address Input */}
            <div className="space-y-2">
              <Label htmlFor="address">Enter Starting Address</Label>
              <Input
                id="address"
                placeholder="e.g., 123 Main St, San Francisco, CA"
                value={startAddress}
                onChange={(e) => setStartAddress(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    handleAddressSubmit();
                  }
                }}
                className="rounded-xl"
              />
            </div>

            <Button
              onClick={handleAddressSubmit}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-xl py-6"
            >
              <MapPin className="w-5 h-5 mr-2" />
              Get Directions from Address
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Location Help Dialog */}
      <Dialog open={showLocationHelpDialog} onOpenChange={setShowLocationHelpDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <MapPin className="w-6 h-6 text-teal-600" />
              Enable Location Access
            </DialogTitle>
            <DialogDescription>
              Choose the instructions for your browser or system to enable location permissions.
            </DialogDescription>
          </DialogHeader>
          
          <Tabs defaultValue="browser" className="mt-4">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="browser">Browser</TabsTrigger>
              <TabsTrigger value="system">System</TabsTrigger>
              <TabsTrigger value="alternative">Alternative</TabsTrigger>
            </TabsList>
            
            <TabsContent value="browser" className="mt-4 space-y-4">
              <div className="bg-teal-50 border border-teal-100 rounded-xl p-6">
                <h3 className="font-semibold text-gray-900 mb-4">Enable Location in Your Browser</h3>
                
                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-sm text-gray-700"><strong>Chrome / Edge:</strong></p>
                    <ul className="text-sm text-gray-600 space-y-1 list-disc list-inside ml-4">
                      <li>Click the <strong>lock icon (🔒)</strong> or <strong>location icon</strong> in the address bar (left side)</li>
                      <li>Find "Location" and change it to <strong>"Allow"</strong></li>
                      <li>Refresh the page and try again</li>
                    </ul>
                  </div>
                  
                  <div className="space-y-2">
                    <p className="text-sm text-gray-700"><strong>Firefox:</strong></p>
                    <ul className="text-sm text-gray-600 space-y-1 list-disc list-inside ml-4">
                      <li>Click the <strong>lock icon (🔒)</strong> in the address bar</li>
                      <li>Click the <strong>"X"</strong> next to "Blocked Temporarily - Access Your Location"</li>
                      <li>Refresh the page and click "Allow" when prompted</li>
                    </ul>
                  </div>
                  
                  <div className="space-y-2">
                    <p className="text-sm text-gray-700"><strong>Safari:</strong></p>
                    <ul className="text-sm text-gray-600 space-y-1 list-disc list-inside ml-4">
                      <li>Go to <strong>Safari &gt; Settings &gt; Websites &gt; Location</strong></li>
                      <li>Find this website and select <strong>"Allow"</strong></li>
                      <li>Refresh the page and try again</li>
                    </ul>
                  </div>
                </div>
              </div>
            </TabsContent>
            
            <TabsContent value="system" className="mt-4 space-y-4">
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-6">
                <h3 className="font-semibold text-gray-900 mb-4">Enable Location Services</h3>
                
                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-sm text-gray-700"><strong>Windows:</strong></p>
                    <ul className="text-sm text-gray-600 space-y-1 list-disc list-inside ml-4">
                      <li>Press <strong>Windows Key + I</strong> to open Settings</li>
                      <li>Go to <strong>Privacy &amp; Security &gt; Location</strong></li>
                      <li>Turn on <strong>"Location services"</strong></li>
                      <li>Turn on <strong>"Let apps access your location"</strong></li>
                      <li>Make sure your browser is allowed in the list below</li>
                    </ul>
                  </div>
                  
                  <div className="space-y-2">
                    <p className="text-sm text-gray-700"><strong>macOS:</strong></p>
                    <ul className="text-sm text-gray-600 space-y-1 list-disc list-inside ml-4">
                      <li>Go to <strong>System Settings &gt; Privacy &amp; Security &gt; Location Services</strong></li>
                      <li>Enable <strong>Location Services</strong></li>
                      <li>Find your browser in the list and enable it</li>
                    </ul>
                  </div>
                </div>
              </div>
            </TabsContent>
            
            <TabsContent value="alternative" className="mt-4 space-y-4">
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-6">
                <h3 className="font-semibold text-gray-900 mb-3">Don't want to share your location?</h3>
                <p className="text-sm text-gray-600 mb-4">
                  No problem! You can manually enter your starting address instead.
                </p>
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <p className="text-sm text-gray-700">
                    <strong>How to use manual address:</strong>
                  </p>
                  <ol className="text-sm text-gray-600 space-y-1 list-decimal list-inside ml-4 mt-2">
                    <li>Close this dialog</li>
                    <li>Enter your address in the "Starting Address" field</li>
                    <li>Click "Get Directions from Address"</li>
                  </ol>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex gap-3 pt-4 border-t">
            <Button
              onClick={() => setShowLocationHelpDialog(false)}
              variant="outline"
              className="flex-1 rounded-xl"
            >
              Close
            </Button>
            <Button
              onClick={() => {
                setShowLocationHelpDialog(false);
                handleUseMyLocation();
              }}
              className="flex-1 bg-teal-600 hover:bg-teal-700 text-white rounded-xl"
            >
              Try Again
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
