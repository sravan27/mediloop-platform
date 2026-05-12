import { useEffect, useRef } from "react";

interface Provider {
  id: string;
  name: string;
  lat: number;
  lon: number;
  type: "doctor" | "pharmacy";
  address: string;
  city: string;
  distance?: number;
  isTenant: boolean;
}

interface ProvidersMapProps {
  providers: Provider[];
  centerLat?: number;
  centerLon?: number;
  radius?: number;
}

export function ProvidersMap({ providers, centerLat, centerLon, radius = 10 }: ProvidersMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const circleRef = useRef<any>(null);
  
  useEffect(() => {
    // Dynamically import Leaflet to avoid SSR issues
    const initMap = async () => {
      if (!mapRef.current) return;
      
      // Import Leaflet dynamically
      const L = await import("leaflet");
      
      // Fix default marker icon paths
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
        iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
      });
      
      // Calculate center
      let center: [number, number];
      if (centerLat && centerLon) {
        center = [centerLat, centerLon];
      } else if (providers.length > 0) {
        const avgLat = providers.reduce((sum, p) => sum + p.lat, 0) / providers.length;
        const avgLon = providers.reduce((sum, p) => sum + p.lon, 0) / providers.length;
        center = [avgLat, avgLon];
      } else {
        center = [49.6116, 6.1319]; // Luxembourg default
      }
      
      // If map already exists, just update markers and circle
      if (mapInstanceRef.current) {
        // Clear existing markers
        markersRef.current.forEach(marker => {
          try {
            marker.remove();
          } catch (e) {
            // Ignore errors if marker already removed
          }
        });
        markersRef.current = [];
        
        // Clear existing circle
        if (circleRef.current) {
          try {
            circleRef.current.remove();
          } catch (e) {
            // Ignore errors if circle already removed
          }
          circleRef.current = null;
        }
        
        // Create custom icons
        const createIcon = (color: string, isDoctor: boolean) => {
          return L.divIcon({
            className: 'custom-marker',
            html: `
              <div style="position: relative;">
                <svg width="32" height="40" viewBox="0 0 32 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M16 0C7.2 0 0 7.2 0 16C0 24 16 40 16 40C16 40 32 24 32 16C32 7.2 24.8 0 16 0Z" fill="${color}"/>
                  <circle cx="16" cy="16" r="8" fill="white"/>
                </svg>
                <div style="position: absolute; top: 10px; left: 50%; transform: translateX(-50%); font-size: 16px;">
                  ${isDoctor ? '🩺' : '💊'}
                </div>
              </div>
            `,
            iconSize: [32, 40],
            iconAnchor: [16, 40],
            popupAnchor: [0, -40],
          });
        };
        
        const doctorIcon = createIcon('#14b8a6', true);
        const pharmacyIcon = createIcon('#8b5cf6', false);
        
        // Add new markers
        providers.forEach(provider => {
          const icon = provider.type === 'doctor' ? doctorIcon : pharmacyIcon;
          
          const marker = L.marker([provider.lat, provider.lon], { icon }).addTo(mapInstanceRef.current);
          markersRef.current.push(marker);
          
          const popupContent = `
            <div style="min-width: 200px;">
              <h3 style="margin: 0 0 8px 0; font-size: 16px; font-weight: 600; color: #111827;">
                ${provider.name}
              </h3>
              <p style="margin: 0 0 4px 0; font-size: 14px; color: #6b7280;">
                ${provider.address}, ${provider.city}
              </p>
              ${provider.distance ? `
                <p style="margin: 4px 0 0 0; font-size: 12px; color: #14b8a6; font-weight: 500;">
                  ${provider.distance.toFixed(1)} km away
                </p>
              ` : ''}
              <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #e5e7eb;">
                <span style="display: inline-block; padding: 4px 8px; background: ${provider.isTenant ? '#14b8a6' : '#8b5cf6'}; color: white; border-radius: 4px; font-size: 12px; font-weight: 500;">
                  ${provider.isTenant ? 'On Mediloop' : 'Not on Mediloop'}
                </span>
              </div>
            </div>
          `;
          
          marker.bindPopup(popupContent);
        });
        
        // Add circle for search radius if center is provided
        if (centerLat && centerLon && radius) {
          circleRef.current = L.circle([centerLat, centerLon], {
            color: '#14b8a6',
            fillColor: '#14b8a6',
            fillOpacity: 0.1,
            radius: radius * 1000, // Convert km to meters
          }).addTo(mapInstanceRef.current);
        }
        
        // Fit bounds to show all markers
        if (providers.length > 0) {
          const bounds = L.latLngBounds(providers.map(p => [p.lat, p.lon]));
          mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50], animate: false });
        } else {
          mapInstanceRef.current.setView(center, 12, { animate: false });
        }
        
        return;
      }
      
      // Create new map
      const map = L.map(mapRef.current, {
        zoomAnimation: false, // Disable zoom animation to prevent errors
      }).setView(center, 12);
      mapInstanceRef.current = map;
      
      // Force invalidate size after a short delay to ensure container is properly sized
      setTimeout(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 100);
      
      // Add tile layer
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);
      
      // Create custom icons
      const createIcon = (color: string, isDoctor: boolean) => {
        return L.divIcon({
          className: 'custom-marker',
          html: `
            <div style="position: relative;">
              <svg width="32" height="40" viewBox="0 0 32 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M16 0C7.2 0 0 7.2 0 16C0 24 16 40 16 40C16 40 32 24 32 16C32 7.2 24.8 0 16 0Z" fill="${color}"/>
                <circle cx="16" cy="16" r="8" fill="white"/>
              </svg>
              <div style="position: absolute; top: 10px; left: 50%; transform: translateX(-50%); font-size: 16px;">
                ${isDoctor ? '🩺' : '💊'}
              </div>
            </div>
          `,
          iconSize: [32, 40],
          iconAnchor: [16, 40],
          popupAnchor: [0, -40],
        });
      };
      
      const doctorIcon = createIcon('#14b8a6', true);
      const pharmacyIcon = createIcon('#8b5cf6', false);
      
      // Add markers for each provider
      providers.forEach(provider => {
        const icon = provider.type === 'doctor' ? doctorIcon : pharmacyIcon;
        
        const marker = L.marker([provider.lat, provider.lon], { icon }).addTo(map);
        markersRef.current.push(marker);
        
        const popupContent = `
          <div style="min-width: 200px;">
            <h3 style="margin: 0 0 8px 0; font-size: 16px; font-weight: 600; color: #111827;">
              ${provider.name}
            </h3>
            <p style="margin: 0 0 4px 0; font-size: 14px; color: #6b7280;">
              ${provider.address}, ${provider.city}
            </p>
            ${provider.distance ? `
              <p style="margin: 4px 0 0 0; font-size: 12px; color: #14b8a6; font-weight: 500;">
                ${provider.distance.toFixed(1)} km away
              </p>
            ` : ''}
            <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #e5e7eb;">
              <span style="display: inline-block; padding: 4px 8px; background: ${provider.isTenant ? '#14b8a6' : '#8b5cf6'}; color: white; border-radius: 4px; font-size: 12px; font-weight: 500;">
                ${provider.isTenant ? 'On Mediloop' : 'Not on Mediloop'}
              </span>
            </div>
          </div>
        `;
        
        marker.bindPopup(popupContent);
      });
      
      // Add circle for search radius if center is provided
      if (centerLat && centerLon && radius) {
        circleRef.current = L.circle([centerLat, centerLon], {
          color: '#14b8a6',
          fillColor: '#14b8a6',
          fillOpacity: 0.1,
          radius: radius * 1000, // Convert km to meters
        }).addTo(map);
      }
      
      // Fit bounds to show all markers
      if (providers.length > 0) {
        const bounds = L.latLngBounds(providers.map(p => [p.lat, p.lon]));
        map.fitBounds(bounds, { padding: [50, 50], animate: false });
      }
    };
    
    initMap();
    
    return () => {
      // Cleanup markers
      markersRef.current.forEach(marker => {
        try {
          marker.remove();
        } catch (e) {
          // Ignore errors if marker already removed
        }
      });
      markersRef.current = [];
      
      // Cleanup circle
      if (circleRef.current) {
        try {
          circleRef.current.remove();
        } catch (e) {
          // Ignore errors if circle already removed
        }
        circleRef.current = null;
      }
      
      // Only remove map on component unmount, not on every update
      // This prevents the error when radius changes
    };
  }, [providers, centerLat, centerLon, radius]);
  
  return (
    <div className="relative w-full h-full">
      <div ref={mapRef} className="w-full h-full" />
      <link 
        rel="stylesheet" 
        href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css"
        crossOrigin=""
      />
      <style>{`
        .leaflet-container {
          width: 100%;
          height: 100%;
        }
      `}</style>
    </div>
  );
}