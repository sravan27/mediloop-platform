import { MapPin, Phone, Mail, Clock, Navigation, Send, MessageSquare, ArrowRight, Headphones, Car, User, Bus, Train, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./ui/alert-dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { toast } from "sonner";
import supportTeamHero from "figma:asset/f63167d231a9c21377531e74fec22a53b17109e4.png";
import { useNavigate } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { motion, AnimatePresence } from "motion/react";
import { useLanguage } from "../contexts/LanguageContext";

export function ContactPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const routingControlRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const startMarkerRef = useRef<any>(null);
  const routeLineRef = useRef<any>(null);
  const currentProfileRef = useRef<string>('car'); // Track current routing profile
  const routeCacheRef = useRef<Map<string, any>>(new Map()); // Cache routes by profile to avoid unnecessary recalculation
  const [showDirections, setShowDirections] = useState(false);
  const [showLocationDialog, setShowLocationDialog] = useState(false);
  const [showLocationHelpDialog, setShowLocationHelpDialog] = useState(false);
  const [startAddress, setStartAddress] = useState("");
  const [startCoords, setStartCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [transportMode, setTransportMode] = useState<'driving' | 'walking' | 'bus' | 'metro'>('driving');
  const [routeInfo, setRouteInfo] = useState<{distance: string; duration: string; instructions: any[]} | null>(null);
  const [showAddressError, setShowAddressError] = useState(false);
  const [addressErrorMessage, setAddressErrorMessage] = useState("");
  
  // Helper function to get direction icon based on instruction type
  const getDirectionIcon = (instruction: any) => {
    const type = instruction.type?.toLowerCase() || '';
    const modifier = instruction.modifier?.toLowerCase() || '';
    
    // Map instruction types to icons
    if (type.includes('depart') || type === 'head') return '🟢';
    if (type.includes('arrive') || type === 'destination') return '🏁';
    if (type === 'turn' || type.includes('turn')) {
      if (modifier.includes('left')) return '↰';
      if (modifier.includes('right')) return '↱';
      if (modifier.includes('sharp') && modifier.includes('left')) return '⤴';
      if (modifier.includes('sharp') && modifier.includes('right')) return '⤵';
      if (modifier.includes('slight') && modifier.includes('left')) return '↖';
      if (modifier.includes('slight') && modifier.includes('right')) return '↗';
      return '↻';
    }
    if (type === 'new name' || type === 'continue') return '⬆';
    if (type.includes('straight')) return '⬆';
    if (type.includes('left')) return '⬅';
    if (type.includes('right')) return '➡';
    if (type.includes('roundabout') || type.includes('rotary')) return '⭕';
    if (type.includes('fork')) return '⑂';
    if (type.includes('merge')) return '⮂';
    if (type.includes('ramp') || type.includes('on ramp') || type.includes('off ramp')) return '⤴';
    if (type.includes('uturn') || type.includes('u-turn')) return '⮌';
    return '➤'; // Default arrow
  };
  
  // Partnership form modal
  const [showPartnershipModal, setShowPartnershipModal] = useState(false);
  const [partnershipData, setPartnershipData] = useState({
    companyName: "",
    contactName: "",
    email: "",
    phone: "",
    partnerType: "",
    message: ""
  });

  // Feedback form modal
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackData, setFeedbackData] = useState({
    name: "",
    email: "",
    category: "",
    rating: "",
    message: ""
  });
  
  // Contact form state
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: ""
  });

  // Initialize map once on mount
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    let isMounted = true;

    const initMap = async () => {
      try {
        // Check if already loaded
        const existingLeafletScript = document.querySelector('script[src*="leaflet.js"]');
        const existingLeafletCSS = document.querySelector('link[href*="leaflet.css"]');
        const existingRoutingScript = document.querySelector('script[src*="leaflet-routing-machine.js"]');
        const existingRoutingCSS = document.querySelector('link[href*="leaflet-routing-machine.css"]');

        const promises: Promise<any>[] = [];

        // Load Leaflet CSS
        if (!existingLeafletCSS) {
          promises.push(
            new Promise((resolve) => {
              const link = document.createElement('link');
              link.rel = 'stylesheet';
              link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
              link.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
              link.crossOrigin = '';
              link.onload = () => resolve(true);
              link.onerror = () => resolve(false);
              document.head.appendChild(link);
            })
          );
        }

        // Load Leaflet JS from CDN
        if (!existingLeafletScript) {
          promises.push(
            new Promise((resolve) => {
              const script = document.createElement('script');
              script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
              script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
              script.crossOrigin = '';
              script.onload = () => {
                console.log('Leaflet script loaded from CDN');
                resolve(true);
              };
              script.onerror = () => {
                console.error('Failed to load Leaflet script');
                resolve(false);
              };
              document.head.appendChild(script);
            })
          );
        }

        // Wait for Leaflet to load first
        if (promises.length > 0) {
          await Promise.all(promises);
          console.log('Leaflet CSS and JS loaded');
          // Small wait to ensure Leaflet is fully initialized
          await new Promise(resolve => setTimeout(resolve, 300));
        }

        // Now load routing CSS
        if (!existingRoutingCSS) {
          await new Promise((resolve) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = 'https://unpkg.com/leaflet-routing-machine@3.2.12/dist/leaflet-routing-machine.css';
            link.onload = () => resolve(true);
            link.onerror = () => resolve(false);
            document.head.appendChild(link);
          });
        }

        // Load routing script AFTER Leaflet is ready
        if (!existingRoutingScript) {
          await new Promise((resolve) => {
            const script = document.createElement('script');
            script.src = 'https://unpkg.com/leaflet-routing-machine@3.2.12/dist/leaflet-routing-machine.js';
            script.onload = () => {
              console.log('Routing script loaded successfully');
              // @ts-ignore
              console.log('L.Routing available:', window.L && window.L.Routing ? 'YES' : 'NO');
              resolve(true);
            };
            script.onerror = () => {
              console.error('Failed to load routing script');
              resolve(false);
            };
            document.head.appendChild(script);
          });
          
          // Wait for routing to fully initialize
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          // @ts-ignore
          console.log('After wait - L.Routing available:', window.L && window.L.Routing ? 'YES' : 'NO');
        }
        
        if (!isMounted || !mapRef.current) return;

        // @ts-ignore
        const L = window.L;
        
        if (!L) {
          console.error('Leaflet not available on window');
          return;
        }

        // Initialize map
        const map = L.map(mapRef.current, {
          center: [37.7749, -122.4194],
          zoom: 13,
          zoomControl: true,
        });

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

        mapInstanceRef.current = map;
        markerRef.current = marker;
        setMapReady(true);
      } catch (error) {
        console.error('Error initializing map:', error);
      }
    };

    initMap();

    // Cleanup
    return () => {
      isMounted = false;
      
      if (routingControlRef.current && mapInstanceRef.current) {
        try {
          mapInstanceRef.current.removeControl(routingControlRef.current);
        } catch (e) {
          // Silently ignore
        }
        routingControlRef.current = null;
      }
      
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.off();
          mapInstanceRef.current.remove();
        } catch (e) {
          // Silently ignore
        }
        mapInstanceRef.current = null;
      }
      
      markerRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Handle routing changes
  useEffect(() => {
    if (!mapReady || !mapInstanceRef.current) {
      return;
    }

    const map = mapInstanceRef.current;
    
    // Add routing if directions are requested
    if (showDirections && startCoords) {
      console.log('=== ROUTING REQUEST ===');
      console.log('From:', startCoords);
      console.log('To: [37.7749, -122.4194]');
      console.log('Transport Mode:', transportMode);
      
      // @ts-ignore
      const L = window.L;
      
      if (!L) {
        console.error('Leaflet not available');
        return;
      }
      
      // Determine the routing profile based on transport mode
      // OSRM v1 uses 'car', 'foot', 'bike' as profile names
      let profile = 'car'; // default
      
      switch (transportMode) {
        case 'driving':
          profile = 'car';
          break;
        case 'walking':
          profile = 'foot';
          break;
        case 'bus':
        case 'metro':
          // OSRM doesn't have public transport routing, so we'll use car as fallback
          profile = 'car';
          break;
      }
      
      console.log('==========================================');
      console.log('🚦 Transport Mode:', transportMode);
      console.log('📍 Calculated OSRM profile:', profile);
      console.log('💾 Stored profile:', currentProfileRef.current);
      console.log('🗺️  Routing exists:', !!routingControlRef.current);
      console.log('🔄 Will recalculate?', currentProfileRef.current !== profile || !routingControlRef.current);
      console.log('==========================================');
      
      // Check if we already have this route cached
      const existingCachedRoute = routeCacheRef.current.get(profile);
      
      // Only recreate routing if profile has actually changed
      if (routingControlRef.current && currentProfileRef.current === profile) {
        console.log('✅ PROFILE UNCHANGED - Only updating tab UI (no route recalculation)');
        
        // Update tabs to show active state
        const container = document.querySelector('.leaflet-routing-container');
        if (container) {
          const existingTabs = container.querySelector('.transport-tabs-list');
          if (existingTabs) {
            const triggers = existingTabs.querySelectorAll('.transport-tab-trigger');
            triggers.forEach((trigger) => {
              const htmlTrigger = trigger as HTMLElement;
              const mode = htmlTrigger.getAttribute('data-mode');
              const isActive = transportMode === mode;
              
              htmlTrigger.style.backgroundColor = isActive ? 'hsl(0 0% 100%)' : 'transparent';
              htmlTrigger.style.color = isActive ? 'hsl(240 5.9% 10%)' : 'hsl(240 3.8% 46.1%)';
              htmlTrigger.style.boxShadow = isActive ? '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)' : 'none';
            });
          }
          
          // Update note
          const existingNote = container.querySelector('.transport-mode-note');
          if (existingNote) {
            existingNote.remove();
          }
          
          if (transportMode === 'bus' || transportMode === 'metro') {
            const note = document.createElement('div');
            note.className = 'transport-mode-note';
            note.style.cssText = `
              padding: 0.75rem 1rem;
              background: hsl(48 96% 89%);
              border-left: 4px solid hsl(38 92% 50%);
              margin: 0;
              font-size: 0.875rem;
              color: hsl(32 95% 44%);
              font-family: system-ui;
              line-height: 1.5;
            `;
            note.innerHTML = `<strong>ℹ️ Note:</strong> Public transport routing is not available. Showing car route as approximation.`;
            
            const tabs = container.querySelector('.transport-tabs-list');
            if (tabs && tabs.nextSibling) {
              container.insertBefore(note, tabs.nextSibling);
            }
          }
        }
        return;
      }
      
      // Check if the route we're about to calculate is already cached and identical to current
      if (routingControlRef.current && existingCachedRoute) {
        // Compare with the currently displayed route (from any profile)
        let currentRouteKey = null;
        routeCacheRef.current.forEach((cachedRoute, cachedProfile) => {
          if (cachedProfile === currentProfileRef.current) {
            currentRouteKey = cachedRoute.routeKey;
          }
        });
        
        if (currentRouteKey && existingCachedRoute.routeKey === currentRouteKey) {
          console.log('✅ ROUTE DATA IDENTICAL - Only updating tab UI and profile reference (no blinking)');
          console.log(`   ${currentProfileRef.current} (key: ${currentRouteKey}) === ${profile} (key: ${existingCachedRoute.routeKey})`);
          
          // Just update the profile reference and tabs
          currentProfileRef.current = profile;
          
          // Update tabs to show active state
          const container = document.querySelector('.leaflet-routing-container');
          if (container) {
            const existingTabs = container.querySelector('.transport-tabs-list');
            if (existingTabs) {
              const triggers = existingTabs.querySelectorAll('.transport-tab-trigger');
              triggers.forEach((trigger) => {
                const htmlTrigger = trigger as HTMLElement;
                const mode = htmlTrigger.getAttribute('data-mode');
                const isActive = transportMode === mode;
                
                htmlTrigger.style.backgroundColor = isActive ? 'hsl(0 0% 100%)' : 'transparent';
                htmlTrigger.style.color = isActive ? 'hsl(240 5.9% 10%)' : 'hsl(240 3.8% 46.1%)';
                htmlTrigger.style.boxShadow = isActive ? '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)' : 'none';
              });
            }
            
            // Update note
            const existingNote = container.querySelector('.transport-mode-note');
            if (existingNote) {
              existingNote.remove();
            }
            
            if (transportMode === 'bus' || transportMode === 'metro') {
              const note = document.createElement('div');
              note.className = 'transport-mode-note';
              note.style.cssText = `
                padding: 0.75rem 1rem;
                background: hsl(48 96% 89%);
                border-left: 4px solid hsl(38 92% 50%);
                margin: 0;
                font-size: 0.875rem;
                color: hsl(32 95% 44%);
                font-family: system-ui;
                line-height: 1.5;
              `;
              note.innerHTML = `<strong>ℹ️ Note:</strong> Public transport routing is not available. Showing car route as approximation.`;
              
              const tabs = container.querySelector('.transport-tabs-list');
              if (tabs && tabs.nextSibling) {
                container.insertBefore(note, tabs.nextSibling);
              }
            }
          }
          
          return; // Exit early - no need to recreate the control
        }
      }
      
      // Profile has changed or no routing exists, recreate with new profile
      console.log(`✓✓✓ PROFILE CHANGED: ${currentProfileRef.current} → ${profile} - RECALCULATING ROUTE`);
      currentProfileRef.current = profile;
      
      // ⚡ SEAMLESS TRANSITION: Don't remove old control yet - keep it visible while new one loads
      // We'll swap them AFTER the new route is calculated (prevents blinking!)
      
      console.log('Leaflet available:', !!L);
      console.log('L.Routing available:', !!L.Routing);
      console.log('L.Routing.control available:', !!(L.Routing && L.Routing.control));
      
      // @ts-ignore - Check if routing is available
      if (L.Routing && typeof L.Routing.control === 'function') {
        console.log('✓ Creating Leaflet Routing Machine control');
        
        try {
          
          const routingControl = L.Routing.control({
            waypoints: [
              L.latLng(startCoords.lat, startCoords.lng),
              L.latLng(37.7749, -122.4194)
            ],
            router: L.Routing.osrmv1({
              // Using OpenStreetMap.de routing server instead of OSRM demo
              // This should provide more accurate and different routes for car vs walking
              serviceUrl: `https://routing.openstreetmap.de/routed-${profile}/route/v1`,
              profile: profile
            }),
            routeWhileDragging: false,
            showAlternatives: false,
            addWaypoints: false,
            fitSelectedRoutes: false,
            show: false,  // ⚡ HIDE the built-in Leaflet panel - we'll use our own React panel
            collapsible: false,
            lineOptions: {
              styles: [{ color: '#14B8A6', weight: 5, opacity: 0.8 }]
            },
            containerClassName: 'custom-routing-container',
            createMarker: function(i: number, waypoint: any, n: number) {
              if (i === 0) {
                const startIcon = L.divIcon({
                  className: 'custom-marker-start',
                  html: '<div style="background: rgb(59, 130, 246); width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(59, 130, 246, 0.6); border: 3px solid white;"><svg width="18" height="18" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2"><circle cx="12" cy="12" r="3"></circle></svg></div>',
                  iconSize: [35, 35],
                  iconAnchor: [17.5, 35],
                });
                return L.marker(waypoint.latLng, { 
                  icon: startIcon,
                  draggable: false
                }).bindPopup('Your Location');
              } else {
                const customIcon = L.divIcon({
                  className: 'custom-marker',
                  html: '<div style="background: rgb(20, 184, 166); width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(20, 184, 166, 0.4); border: 3px solid white;"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg></div>',
                  iconSize: [40, 40],
                  iconAnchor: [20, 40],
                });
                return L.marker(waypoint.latLng, { 
                  icon: customIcon,
                  draggable: false
                }).bindPopup('<div style="text-align: center; font-family: system-ui; padding: 4px;"><strong style="color: rgb(20, 184, 166); font-size: 14px;">Mediloop Headquarters</strong><br/><span style="color: #6b7280; font-size: 12px;">San Francisco, CA</span></div>');
              }
            }
          });
          
          console.log('✓ Routing control created - waiting for route calculation before swap');
          
          // Store reference to old control for cleanup
          const oldRoutingControl = routingControlRef.current;
          
          // ⚡ DON'T remove old control yet - wait for new route to load first!
          
          // ⚡ CRITICAL: Wait for route to load BEFORE showing panel
          routingControl.on('routesfound', function(e: any) {
            console.log('🗺️ ========== OSRM API RESPONSE ==========');
            console.log('Profile used:', profile);
            console.log('Transport mode:', transportMode);
            if (e.routes && e.routes[0]) {
              const route = e.routes[0];
              console.log('📏 Distance:', route.summary.totalDistance, 'meters');
              console.log('⏱️ Time:', route.summary.totalTime, 'seconds');
              console.log('📍 Number of waypoints:', route.coordinates?.length);
              console.log('🛣️ Full route data:', route);
              console.log('🌐 API URL that was called:', `https://routing.openstreetmap.de/routed-${profile}/route/v1/${startCoords.lng},${startCoords.lat};-122.4194,37.7749`);
              
              // Cache the route data with a unique key based on distance+time
              const routeKey = `${route.summary.totalDistance}_${route.summary.totalTime}`;
              routeCacheRef.current.set(profile, { routeKey, data: e.routes });
              console.log('💾 Cached route for profile:', profile, 'with key:', routeKey);
              
              // ⚡ UPDATE REACT STATE with route info for custom panel
              const distanceKm = (route.summary.totalDistance / 1000).toFixed(2);
              const durationMin = (route.summary.totalTime / 60).toFixed(1);
              setRouteInfo({
                distance: `${distanceKm} km`,
                duration: `${durationMin} min`,
                instructions: route.instructions || []
              });
              console.log('✅ Updated React state with route info');
              
              // ⚡ NOW remove old control (after new route is visible - seamless!)
              if (oldRoutingControl && oldRoutingControl !== routingControl) {
                try {
                  map.removeControl(oldRoutingControl);
                  console.log('✓ Old routing control removed AFTER new route loaded');
                } catch (e) {
                  console.error('Error removing old routing control:', e);
                }
              }
              
              // Check if other profiles have the same route (OSRM bug detection)
              routeCacheRef.current.forEach((cachedRoute, cachedProfile) => {
                if (cachedProfile !== profile && cachedRoute.routeKey === routeKey) {
                  console.warn(`⚠️ WARNING: ${profile} and ${cachedProfile} returned IDENTICAL routes! This shouldn't happen.`);
                  console.warn(`⚠️ The OSRM demo server may be caching incorrectly or the routes are genuinely identical.`);
                }
              });
            }
            console.log('=========================================');
            
            // ⚡ Route loaded successfully!
            console.log('⚡ Route loaded and displayed');
            
            // Clean up old markers
            if (startMarkerRef.current) {
              try {
                map.removeLayer(startMarkerRef.current);
                startMarkerRef.current = null;
              } catch (e) {
                // Ignore if already removed
              }
            }
            
            if (routeLineRef.current) {
              try {
                map.removeLayer(routeLineRef.current);
                routeLineRef.current = null;
              } catch (e) {
                // Ignore if already removed
              }
            }
          });
          
          // Add new control to map (hidden panel - we use custom React panel)
          routingControl.addTo(map);
          routingControlRef.current = routingControl;

          // Handle routing start
          routingControl.on('routingstart', function() {
            console.log(`⏳ Routing started - fetching ${profile} route from OSRM... (Transport mode: ${transportMode})`);
          });

          // Handle routing errors
          routingControl.on('routingerror', function(e: any) {
            console.error('✗ ROUTING ERROR:', e);
            console.error('Error details:', e.error);
          });
          
          console.log('✓ Event listeners attached');
        } catch (error) {
          console.error('✗ Error creating routing control:', error);
        }
      } else {
        console.error('✗ Leaflet Routing Machine NOT available');
        console.log('Will use fallback straight line');
        
        // Fallback to simple line
        const latlngs = [
          [startCoords.lat, startCoords.lng],
          [37.7749, -122.4194]
        ];
        
        routeLineRef.current = L.polyline(latlngs, {
          color: '#14B8A6',
          weight: 5,
          opacity: 0.8,
          dashArray: '10, 10'
        }).addTo(map);
        
        const startIcon = L.divIcon({
          className: 'custom-marker-start',
          html: '<div style="background: rgb(59, 130, 246); width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(59, 130, 246, 0.6); border: 3px solid white;"><svg width="18" height="18" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2"><circle cx="12" cy="12" r="3"></circle></svg></div>',
          iconSize: [35, 35],
          iconAnchor: [17.5, 35],
        });
        
        startMarkerRef.current = L.marker([startCoords.lat, startCoords.lng], { 
          icon: startIcon 
        }).addTo(map).bindPopup('Your Location');
        
        map.fitBounds([
          [startCoords.lat, startCoords.lng],
          [37.7749, -122.4194]
        ], { padding: [50, 50] });
      }
    } else if (!showDirections) {
      // Reset view
      map.setView([37.7749, -122.4194], 13);
    }
  }, [showDirections, startCoords, mapReady, transportMode]);

  const handleUseMyLocation = async () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser. Please enter an address manually.", { duration: 5000 });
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
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        setStartCoords(coords);
        setStartAddress("Current Location");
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
    if (!startAddress.trim()) return;

    try {
      // Geocode address using Nominatim
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(startAddress)}`,
        {
          signal: AbortSignal.timeout(10000) // 10 second timeout
        }
      );
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();

      if (data && data.length > 0) {
        const coords = {
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon)
        };
        setStartCoords(coords);
        setShowDirections(true);
        setShowLocationDialog(false);
      } else {
        setAddressErrorMessage(`We couldn't find the address "${startAddress}". Please check the spelling and try again with a more specific address (include city and country).`);
        setShowAddressError(true);
      }
    } catch (error) {
      console.error("Error geocoding address:", error);
      
      // Handle specific error types
      if (error instanceof Error) {
        if (error.name === 'AbortError' || error.name === 'TimeoutError') {
          setAddressErrorMessage("The request took too long. Please check your internet connection and try again.");
        } else if (error.message.includes('HTTP error')) {
          setAddressErrorMessage("The geocoding service is currently unavailable. Please try again later.");
        } else {
          setAddressErrorMessage("We're having trouble finding this address. Please check your internet connection and try again.");
        }
      } else {
        setAddressErrorMessage("An unexpected error occurred. Please try again.");
      }
      
      setShowAddressError(true);
    }
  };

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log("Form submitted:", formData);
    alert("Thank you for your message! We'll get back to you soon.");
    setFormData({
      name: "",
      email: "",
      phone: "",
      subject: "",
      message: ""
    });
  };

  const handlePartnershipChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setPartnershipData({
      ...partnershipData,
      [e.target.name]: e.target.value
    });
  };

  const handlePartnershipSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log("Partnership form submitted:", partnershipData);
    alert("Thank you for your interest! We'll get back to you soon.");
    setPartnershipData({
      companyName: "",
      contactName: "",
      email: "",
      phone: "",
      partnerType: "",
      message: ""
    });
    setShowPartnershipModal(false);
  };

  const handleFeedbackChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFeedbackData({
      ...feedbackData,
      [e.target.name]: e.target.value
    });
  };

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log("Feedback form submitted:", feedbackData);
    alert("Thank you for your feedback! We'll get back to you soon.");
    setFeedbackData({
      name: "",
      email: "",
      category: "",
      rating: "",
      message: ""
    });
    setShowFeedbackModal(false);
  };

  return (
    <>
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-teal-50 via-blue-50 to-violet-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <Badge className="bg-teal-600 hover:bg-teal-600 text-white px-4 py-2 inline-flex items-center gap-2">
                <MessageSquare className="w-4 h-4" />
                {t('contact.heroBadge')}
              </Badge>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('contact.heroTitle1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                    {t('contact.heroTitle2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  {t('contact.heroSubtitle')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 rounded-xl group">
                  {t('contact.sendMessageBtn')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl">
                  {t('contact.viewLocationBtn')}
                </Button>
              </div>

              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-teal-600">24/7</div>
                  <div className="text-sm text-gray-600">{t('contact.stat1')}</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">&lt;1h</div>
                  <div className="text-sm text-gray-600">{t('contact.stat2')}</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">10+</div>
                  <div className="text-sm text-gray-600">{t('contact.stat3')}</div>
                </div>
              </div>
            </div>

            <div className="relative lg:h-[500px]">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback 
                  src={supportTeamHero}
                  alt="Support Team"
                  className="w-full h-full object-cover"
                />
              </div>
              {/* Floating badge element */}
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-teal-100 flex items-center justify-center">
                    <Headphones className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">{t('contact.supportBadge')}</div>
                    <div className="text-xs text-gray-500">{t('contact.supportSubtext')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Contact Form Section */}
      <section className="py-20 bg-gradient-to-b from-white to-gray-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12">
            {/* Contact Form */}
            <div className="bg-white rounded-3xl border border-gray-200 p-8 lg:p-12 shadow-xl hover:shadow-2xl transition-all duration-300 relative overflow-hidden group">
              {/* Decorative gradient overlay */}
              <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-full blur-3xl opacity-0 group-hover:opacity-30 transition-opacity duration-500 -mr-32 -mt-32"></div>
              
              <div className="relative z-10">
                <div className="mb-8">
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-teal-100 to-cyan-100 rounded-full mb-4">
                    <MessageSquare className="w-4 h-4 text-teal-600" />
                    <span className="text-sm text-teal-700">{t('contact.formBadge')}</span>
                  </div>
                  <h2 className="text-3xl text-gray-900 mb-4">{t('contact.formTitle')}</h2>
                  <p className="text-gray-600">
                    {t('contact.formSubtitle')}
                  </p>
                </div>

                <form onSubmit={handleFormSubmit} className="space-y-6">
                  <div className="grid md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label htmlFor="name">{t('contact.nameLabel')}</Label>
                      <Input
                        id="name"
                        name="name"
                        type="text"
                        placeholder={t('contact.namePlaceholder')}
                        value={formData.name}
                        onChange={handleFormChange}
                        required
                        className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">{t('contact.emailLabel')}</Label>
                      <Input
                        id="email"
                        name="email"
                        type="email"
                        placeholder={t('contact.emailPlaceholder')}
                        value={formData.email}
                        onChange={handleFormChange}
                        required
                        className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                      />
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label htmlFor="phone">{t('contact.phoneLabel')}</Label>
                      <Input
                        id="phone"
                        name="phone"
                        type="tel"
                        placeholder={t('contact.phonePlaceholder')}
                        value={formData.phone}
                        onChange={handleFormChange}
                        className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="subject">{t('contact.subjectLabel')}</Label>
                      <Input
                        id="subject"
                        name="subject"
                        type="text"
                        placeholder={t('contact.subjectPlaceholder')}
                        value={formData.subject}
                        onChange={handleFormChange}
                        required
                        className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="message">{t('contact.messageLabel')}</Label>
                    <Textarea
                      id="message"
                      name="message"
                      placeholder={t('contact.messagePlaceholder')}
                      value={formData.message}
                      onChange={handleFormChange}
                      required
                      rows={6}
                      className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500 resize-none"
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl py-6 text-lg group"
                  >
                    <Send className="w-5 h-5 mr-2 group-hover:translate-x-1 transition-transform" />
                    {t('contact.submitBtn')}
                  </Button>
                </form>
              </div>
            </div>

            {/* Why Contact Us */}
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-teal-100 to-cyan-100 rounded-full mb-4">
                  <Headphones className="w-4 h-4 text-teal-600" />
                  <span className="text-sm text-teal-700">{t('contactPage.supportBadge')}</span>
                </div>
                <h2 className="text-3xl text-gray-900 mb-4">{t('contactPage.whyReachOutTitle')}</h2>
                <p className="text-gray-600 mb-8">
                  {t('contactPage.whyReachOutDesc')}
                </p>
              </div>

              <div className="space-y-4">
                {[
                  {
                    icon: Phone,
                    titleKey: "inquiry1Title",
                    descKey: "inquiry1Desc",
                    onClick: () => navigate('/help')
                  },
                  {
                    icon: Mail,
                    titleKey: "inquiry2Title",
                    descKey: "inquiry2Desc",
                    onClick: () => navigate('/help?category=Technology')
                  },
                  {
                    icon: MessageSquare,
                    titleKey: "inquiry3Title",
                    descKey: "inquiry3Desc",
                    onClick: () => setShowPartnershipModal(true)
                  },
                  {
                    icon: Headphones,
                    titleKey: "inquiry4Title",
                    descKey: "inquiry4Desc",
                    onClick: () => setShowFeedbackModal(true)
                  }
                ].map((item, index) => (
                  <div 
                    key={index} 
                    className="bg-white rounded-2xl border border-gray-200 p-6 hover:shadow-lg transition-all duration-300 group cursor-pointer"
                    onClick={item.onClick}
                  >
                    <div className="flex items-start gap-4">
                      <div className="p-3 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-xl flex-shrink-0 group-hover:scale-110 transition-transform duration-300">
                        <item.icon className="w-6 h-6 text-teal-600" />
                      </div>
                      <div className="flex-1">
                        <h3 className="text-lg mb-2 text-gray-900">{t(`contactPage.${item.titleKey}`)}</h3>
                        <p className="text-gray-600 text-sm">{t(`contactPage.${item.descKey}`)}</p>
                      </div>
                      <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-teal-600 group-hover:translate-x-1 transition-all flex-shrink-0" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Map Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-teal-100 to-cyan-100 rounded-full mb-4">
              <MapPin className="w-4 h-4 text-teal-600" />
              <span className="text-sm font-medium text-teal-700">{t('contactPage.visitUsBadge')}</span>
            </div>
            <h2 className="text-4xl lg:text-5xl text-gray-900 mb-6">
              {t('contactPage.locationTitle')}
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('contactPage.locationDesc')}
            </p>
          </div>

          {/* Unified Location Card */}
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden relative z-10">
            <div className="flex flex-col lg:flex-row gap-0">
              
              {/* Left Panel - Directions (shows when active) */}
              <AnimatePresence mode="wait">
                {routeInfo && showDirections && (
                  <motion.div
                    key="directions-panel"
                    initial={{ x: -100, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: -100, opacity: 0 }}
                    transition={{ 
                      type: "spring",
                      stiffness: 300,
                      damping: 30,
                      opacity: { duration: 0.2 }
                    }}
                    className="lg:w-96 bg-gradient-to-br from-teal-50/30 via-cyan-50/20 to-white border-r border-teal-100/50 p-6 lg:h-[750px] flex flex-col overflow-hidden shadow-lg"
                  >
                    {/* Header */}
                    <div className="mb-4 pb-4 border-b border-gradient-to-r from-teal-200/50 to-cyan-200/50 flex-shrink-0">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center shadow-md">
                              <Navigation className="w-4 h-4 text-white" />
                            </div>
                            <h3 className="text-lg text-gray-900" style={{ fontWeight: '600' }}>Directions</h3>
                          </div>
                          <p className="text-sm text-gray-600 ml-10">Choose your transport mode</p>
                        </div>
                        <button
                          onClick={() => {
                            // Clean up routing control when closing
                            if (routingControlRef.current && mapInstanceRef.current) {
                              try {
                                mapInstanceRef.current.removeControl(routingControlRef.current);
                                routingControlRef.current = null;
                                currentProfileRef.current = null;
                              } catch (e) {
                                console.error('Error removing routing control:', e);
                              }
                            }
                            
                            setShowDirections(false);
                            setStartCoords(null);
                            setRouteInfo(null);
                          }}
                          className="text-gray-400 hover:text-teal-600 transition-all p-2 rounded-lg hover:bg-teal-50"
                          aria-label="Close directions"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  
                    {/* Transport Mode Tabs - Pill Style */}
                    <div className="mb-6 flex-shrink-0">
                      <div className="bg-white rounded-full p-2 flex items-center gap-2 justify-center" style={{ boxShadow: '0 2px 12px rgba(0, 0, 0, 0.08)' }}>
                        {[
                          { id: 'driving', icon: Car },
                          { id: 'walking', icon: User },
                          { id: 'bus', icon: Bus },
                          { id: 'metro', icon: Train }
                        ].map((mode, index) => {
                          const Icon = mode.icon;
                          return (
                            <div key={mode.id} className="flex items-center gap-2">
                              <button
                                onClick={() => setTransportMode(mode.id as any)}
                                className={`p-3 flex items-center justify-center transition-all rounded-full ${
                                  transportMode === mode.id
                                    ? 'bg-gradient-to-br from-teal-500 to-cyan-500 shadow-lg'
                                    : 'hover:bg-gray-50'
                                }`}
                              >
                                <Icon className={`w-5 h-5 transition-colors ${transportMode === mode.id ? 'text-white' : 'text-gray-500'}`} />
                              </button>
                              {index < 3 && (
                                <div className="w-1.5 h-1.5 rounded-full bg-gray-300" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  
                    {/* Route Summary */}
                    <motion.div
                      initial={{ scale: 0.95, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.1 }}
                      className="bg-gradient-to-br from-white to-teal-50/30 rounded-xl p-5 mb-6 shadow-md border border-teal-100 flex-shrink-0"
                    >
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex-1">
                          <p className="text-xs text-gray-500 mb-1">Distance</p>
                          <p className="text-xl bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent" style={{ fontWeight: '700' }}>{routeInfo.distance}</p>
                        </div>
                        <div className="w-px h-10 bg-gradient-to-b from-teal-200 to-cyan-200"></div>
                        <div className="flex-1 text-right">
                          <p className="text-xs text-gray-500 mb-1">Duration</p>
                          <p className="text-xl bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent" style={{ fontWeight: '700' }}>{routeInfo.duration}</p>
                        </div>
                      </div>
                      
                      <div className="space-y-2 pt-3 border-t border-teal-100">
                        <div className="flex items-center gap-3 text-sm bg-green-50 rounded-lg p-2">
                          <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center text-white text-xs">📍</div>
                          <span className="text-gray-700">Your Location</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm bg-teal-50 rounded-lg p-2">
                          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center text-white text-xs">🏥</div>
                          <span className="text-gray-700">Mediloop HQ</span>
                        </div>
                      </div>
                    </motion.div>
                  
                    {/* Turn-by-turn directions */}
                    {routeInfo.instructions && routeInfo.instructions.length > 0 && (
                      <div className="flex-1 overflow-hidden flex flex-col min-h-0">
                        <div className="flex items-center gap-2 mb-3 flex-shrink-0">
                          <div className="w-1 h-6 bg-gradient-to-b from-teal-500 to-cyan-500 rounded-full"></div>
                          <h4 className="text-sm text-gray-900" style={{ fontWeight: '600' }}>Step-by-step</h4>
                        </div>
                        <div className="flex-1 overflow-y-auto space-y-3 pr-2 min-h-0" style={{ 
                          scrollbarWidth: 'thin',
                          scrollbarColor: '#14B8A6 #f3f4f6'
                        }}>
                          {routeInfo.instructions.map((instruction: any, index: number) => (
                            <motion.div
                              key={index}
                              initial={{ x: -20, opacity: 0 }}
                              animate={{ x: 0, opacity: 1 }}
                              transition={{ delay: index * 0.05, duration: 0.3 }}
                              className="flex gap-3 items-start bg-white rounded-lg p-3 shadow-sm border border-teal-100/50 hover:border-teal-300 hover:shadow-md transition-all group"
                            >
                              <div className="flex-shrink-0 w-8 h-8 bg-gradient-to-br from-teal-50 to-cyan-50 rounded-full flex items-center justify-center group-hover:from-teal-100 group-hover:to-cyan-100 transition-all" style={{ fontSize: '1.1rem' }}>
                                {getDirectionIcon(instruction)}
                              </div>
                              <span className="flex-1 text-gray-700" style={{ fontSize: '0.875rem', lineHeight: '1.5' }}>
                                {instruction.text || instruction.type}
                              </span>
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
              
              {/* Map - Flexible width */}
              <div className="flex-1 relative">
                <div 
                  ref={mapRef} 
                  className="w-full h-96 lg:h-[750px]"
                  style={{ minHeight: '384px' }}
                ></div>
              </div>

              {/* All Information - Right Panel (shows when directions are NOT active) */}
              {(!showDirections || !routeInfo) && (
              <div className="lg:w-96 bg-gradient-to-br from-gray-50 to-white border-l border-gray-200">
                <div className="p-8 lg:p-10 lg:h-[750px] flex flex-col justify-center gap-6">
                
                {/* Office Picture */}
                <div>
                  <ImageWithFallback 
                    src="https://images.unsplash.com/photo-1762075314731-43d62a33c1f8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtb2Rlcm4lMjBoZWFsdGhjYXJlJTIwb2ZmaWNlJTIwYnVpbGRpbmd8ZW58MXx8fHwxNzYyMjEzNDM1fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
                    alt="Mediloop Office Building"
                    className="w-full h-36 object-cover rounded-2xl"
                  />
                </div>

                {/* Address */}
                <div>
                  <div className="flex items-start gap-4">
                    <div className="p-3 bg-teal-100 rounded-xl flex-shrink-0">
                      <MapPin className="w-6 h-6 text-teal-600" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg mb-2 text-gray-900">Our Address</h3>
                      <p className="text-gray-700">Mediloop Headquarters</p>
                      <p className="text-gray-600">123 Healthcare Avenue</p>
                      <p className="text-gray-600">San Francisco, CA 94102</p>
                      <p className="text-gray-600">United States</p>
                    </div>
                  </div>
                </div>

                {/* Contact Info */}
                <div>
                  <div className="flex items-start gap-4">
                    <div className="p-3 bg-cyan-100 rounded-xl flex-shrink-0">
                      <Phone className="w-6 h-6 text-cyan-600" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg mb-2 text-gray-900">Contact</h3>
                      <p className="text-gray-700">Phone: +1 (555) 123-4567</p>
                      <p className="text-gray-700">Email: support@mediloop.com</p>
                    </div>
                  </div>
                </div>

                {/* Get Directions Button */}
                <div>
                  <Button
                    onClick={() => setShowLocationDialog(true)}
                    className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl py-6 group"
                  >
                    <Navigation className="w-5 h-5 mr-2 group-hover:rotate-45 transition-transform" />
                    Get Directions
                  </Button>
                </div>

                {/* Office Hours */}
                <div>
                  <div className="flex items-start gap-4">
                    <div className="p-3 bg-blue-100 rounded-xl flex-shrink-0">
                      <Clock className="w-6 h-6 text-blue-600" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg mb-2 text-gray-900">Office Hours</h3>
                      <div className="space-y-2 text-sm">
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
              </div>
              )}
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
                  <span className="bg-white px-2 text-gray-500">Or enter address</span>
                </div>
              </div>

              {/* Manual Address Input */}
              <div className="space-y-2">
                <Label htmlFor="address">Starting Address</Label>
                <Input
                  id="address"
                  type="text"
                  placeholder="Enter your address..."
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
                className="w-full bg-teal-600 hover:bg-teal-700 text-white rounded-xl"
              >
                Show Directions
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
                      <li>Click "Show Directions"</li>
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

      {/* Partnership Form Modal */}
      <Dialog open={showPartnershipModal} onOpenChange={setShowPartnershipModal}>
        <DialogContent className="max-w-2xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <User className="w-6 h-6 text-teal-600" />
              Partnership Inquiry
            </DialogTitle>
            <DialogDescription>
              Fill out the form below to express your interest in partnering with Mediloop.
            </DialogDescription>
          </DialogHeader>
          
          <form onSubmit={handlePartnershipSubmit} className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="companyName">Company Name *</Label>
                <Input
                  id="companyName"
                  name="companyName"
                  type="text"
                  placeholder="Your Company Name"
                  value={partnershipData.companyName}
                  onChange={handlePartnershipChange}
                  required
                  className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contactName">Contact Name *</Label>
                <Input
                  id="contactName"
                  name="contactName"
                  type="text"
                  placeholder="Your Name"
                  value={partnershipData.contactName}
                  onChange={handlePartnershipChange}
                  required
                  className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="email">Email Address *</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="Your Email"
                  value={partnershipData.email}
                  onChange={handlePartnershipChange}
                  required
                  className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  placeholder="+1 (555) 123-4567"
                  value={partnershipData.phone}
                  onChange={handlePartnershipChange}
                  className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="partnerType">Partner Type *</Label>
              <Select
                value={partnershipData.partnerType}
                onValueChange={(value) => setPartnershipData({...partnershipData, partnerType: value})}
              >
                <SelectTrigger className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500">
                  <SelectValue placeholder="Select Partner Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="healthcareProvider">Healthcare Provider</SelectItem>
                  <SelectItem value="pharmacy">Pharmacy</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="message">Message *</Label>
              <Textarea
                id="message"
                name="message"
                placeholder="Tell us more about your partnership interest..."
                value={partnershipData.message}
                onChange={handlePartnershipChange}
                required
                rows={6}
                className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500 resize-none"
              />
            </div>

            <Button
              type="submit"
              className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl py-6 text-lg group"
            >
              <Send className="w-5 h-5 mr-2 group-hover:translate-x-1 transition-transform" />
              Submit Inquiry
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Feedback Form Modal */}
      <Dialog open={showFeedbackModal} onOpenChange={setShowFeedbackModal}>
        <DialogContent className="max-w-2xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <MessageSquare className="w-6 h-6 text-teal-600" />
              Provide Feedback
            </DialogTitle>
            <DialogDescription>
              Help us improve by sharing your feedback and suggestions.
            </DialogDescription>
          </DialogHeader>
          
          <form onSubmit={handleFeedbackSubmit} className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="name">Full Name *</Label>
                <Input
                  id="name"
                  name="name"
                  type="text"
                  placeholder="Your Name"
                  value={feedbackData.name}
                  onChange={handleFeedbackChange}
                  required
                  className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email Address *</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="Your Email"
                  value={feedbackData.email}
                  onChange={handleFeedbackChange}
                  required
                  className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="category">Feedback Category *</Label>
              <Select
                value={feedbackData.category}
                onValueChange={(value) => setFeedbackData({...feedbackData, category: value})}
              >
                <SelectTrigger className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500">
                  <SelectValue placeholder="Select Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="service">Service Quality</SelectItem>
                  <SelectItem value="support">Support</SelectItem>
                  <SelectItem value="features">Features</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="rating">Rating *</Label>
              <Select
                value={feedbackData.rating}
                onValueChange={(value) => setFeedbackData({...feedbackData, rating: value})}
              >
                <SelectTrigger className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500">
                  <SelectValue placeholder="Select Rating" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5 - Excellent</SelectItem>
                  <SelectItem value="4">4 - Good</SelectItem>
                  <SelectItem value="3">3 - Average</SelectItem>
                  <SelectItem value="2">2 - Poor</SelectItem>
                  <SelectItem value="1">1 - Very Poor</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="message">Message *</Label>
              <Textarea
                id="message"
                name="message"
                placeholder="Tell us more about your feedback..."
                value={feedbackData.message}
                onChange={handleFeedbackChange}
                required
                rows={6}
                className="rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500 resize-none"
              />
            </div>

            <Button
              type="submit"
              className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl py-6 text-lg group"
            >
              <Send className="w-5 h-5 mr-2 group-hover:translate-x-1 transition-transform" />
              Submit Feedback
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Address Error Dialog */}
      <AlertDialog open={showAddressError} onOpenChange={setShowAddressError}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <span className="text-2xl">📍</span>
              Address Not Found
            </AlertDialogTitle>
            <AlertDialogDescription className="text-base pt-2">
              {addressErrorMessage}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction className="bg-teal-600 hover:bg-teal-700 text-white">
              Try Again
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}