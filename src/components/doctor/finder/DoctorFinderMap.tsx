
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { MapPin, Map as MapIcon, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getMapboxToken } from '@/services/mapbox';
import { LocalCache } from '@/lib/cache';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { Doctor } from '@/lib/types/overpass.types';

interface DoctorFinderMapProps {
  doctors: Doctor[];
  userLocation: { lat: number; lon: number } | null;
  useLocationFilter: boolean;
  onDoctorSelect: (doctorId: string, source?: string) => void;
  /** Called when no token or map cannot load — parent can switch to list view. */
  onMapUnavailable?: () => void;
}

/**
 * Interactive Mapbox map for doctor finder. Requires a valid Mapbox public token
 * (`VITE_MAPBOX_ACCESS_TOKEN` or backend `MAPBOX_ACCESS_TOKEN` via `/api/public/mapbox-token`).
 */
export const DoctorFinderMap: React.FC<DoctorFinderMapProps> = ({
  doctors,
  userLocation,
  useLocationFilter,
  onDoctorSelect,
  onMapUnavailable,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [, setHoveredDoctor] = useState<string | null>(null);
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const doctorMarkers = useRef<mapboxgl.Marker[]>([]);
  const userLocationMarker = useRef<mapboxgl.Marker | null>(null);

  const [mapboxToken, setMapboxToken] = useState<string | null>(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const mapInitialized = useRef(false);
  const notifiedUnavailable = useRef(false);

  const notifyUnavailable = useCallback(() => {
    if (notifiedUnavailable.current) return;
    notifiedUnavailable.current = true;
    onMapUnavailable?.();
  }, [onMapUnavailable]);

  useEffect(() => {
    const fetchMapboxToken = async () => {
      try {
        const token = await getMapboxToken();
        if (token) {
          setMapboxToken(token);
          mapboxgl.accessToken = token;
        } else {
          setIsLoading(false);
          setMapError(
            'Map needs a Mapbox access token (VITE_MAPBOX_ACCESS_TOKEN or server MAPBOX_ACCESS_TOKEN). Use the List tab to browse doctors.',
          );
          notifyUnavailable();
        }
      } catch {
        setIsLoading(false);
        setMapError('Could not load map configuration.');
        notifyUnavailable();
      }
    };

    if (!mapboxToken) {
      void fetchMapboxToken();
    }
  }, [mapboxToken, notifyUnavailable]);

  useEffect(() => {
    if (!mapContainer.current || !mapboxToken || mapInitialized.current) {
      return;
    }

    const el = mapContainer.current;
    /* Container must stay Mapbox-only; do not clear with removeChild — conflicts with React. */

    setIsLoading(true);
    setMapError(null);

    const defaultCenter: [number, number] = userLocation
      ? [userLocation.lon, userLocation.lat]
      : [6.1296, 49.8153];

    let mapInstance: mapboxgl.Map;
    try {
      mapInstance = new mapboxgl.Map({
        container: el,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: defaultCenter,
        zoom: 12,
        attributionControl: true,
        trackResize: true,
        minZoom: 2,
        cooperativeGestures: true,
      });
      map.current = mapInstance;
    } catch (e) {
      console.error('DoctorFinderMap: failed to create map', e);
      setMapError('Could not start the map.');
      setIsLoading(false);
      notifyUnavailable();
      return;
    }

    mapInstance.once('load', () => {
      console.log('DoctorFinderMap: map loaded');
      setIsLoading(false);
      setIsMapLoaded(true);
      mapInitialized.current = true;

      mapInstance.addControl(
        new mapboxgl.NavigationControl({ showCompass: false }),
        'top-right',
      );
      mapInstance.dragRotate.disable();
      mapInstance.touchZoomRotate.disableRotation();

      updateMarkers();
    });

    mapInstance.on('error', (e) => {
      console.warn('DoctorFinderMap: map error (often a blocked tile or tracker):', e);
    });

    return () => {
      mapInitialized.current = false;
      setIsMapLoaded(false);
      if (map.current) {
        try {
          map.current.remove();
        } catch {
          /* ignore */
        }
        map.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- init once per token; location handled by flyTo
  }, [mapboxToken]);

  const updateMarkers = useCallback(() => {
    if (!map.current || !map.current.loaded()) {
      return;
    }

    while (doctorMarkers.current.length > 0) {
      const marker = doctorMarkers.current.pop();
      if (marker) marker.remove();
    }

    if (userLocationMarker.current) {
      userLocationMarker.current.remove();
      userLocationMarker.current = null;
    }

    if (userLocation) {
      const userEl = document.createElement('div');
      userEl.className = 'user-location-marker';
      userEl.style.width = '20px';
      userEl.style.height = '20px';
      userEl.style.borderRadius = '50%';
      userEl.style.backgroundColor = '#3b82f6';
      userEl.style.border = '2px solid white';
      userEl.style.boxShadow = '0 0 0 2px rgba(59, 130, 246, 0.3)';

      try {
        userLocationMarker.current = new mapboxgl.Marker(userEl)
          .setLngLat([userLocation.lon, userLocation.lat])
          .addTo(map.current);
      } catch (err) {
        console.error('Error adding user marker:', err);
      }
    }

    for (const doctor of doctors) {
      if (!doctor.coordinates?.lat || !doctor.coordinates?.lon) continue;

      try {
        const doctorLat = parseFloat(doctor.coordinates.lat.toString());
        const doctorLon = parseFloat(doctor.coordinates.lon.toString());

        if (isNaN(doctorLat) || isNaN(doctorLon)) continue;

        const el = document.createElement('div');
        el.className = 'doctor-marker';
        el.style.width = '30px';
        el.style.height = '30px';
        el.style.backgroundColor = '#10b981';
        el.style.borderRadius = '50%';
        el.style.border = '3px solid white';
        el.style.cursor = 'pointer';
        el.style.boxShadow = '0 2px 4px rgba(0,0,0,0.2)';

        const popupHTML = `
          <div class="p-2">
            <h3 class="font-semibold">${doctor.full_name || 'Doctor'}</h3>
            <p class="text-xs text-gray-600">${(doctor.address || doctor.city) || 'No address'}</p>
            ${doctor.distance !== undefined ? `<p class="text-xs font-medium mt-1">Distance: ${typeof doctor.distance === 'number' ? `${doctor.distance.toFixed(1)} km` : doctor.distance}</p>` : ''}
            <button class="w-full mt-2 bg-primary text-primary-foreground px-3 py-1 rounded text-sm hover:bg-primary/90 flex items-center justify-center gap-2" onclick="window.connectDoctor('${doctor.id}', '${doctor.source || 'database'}')">
              Connect
            </button>
          </div>
        `;

        const popup = new mapboxgl.Popup({
          offset: 25,
          closeButton: false,
          maxWidth: '300px',
        }).setHTML(popupHTML);

        const marker = new mapboxgl.Marker(el)
          .setLngLat([doctorLon, doctorLat])
          .addTo(map.current);

        el.addEventListener('mouseenter', () => {
          try {
            marker.setPopup(popup);
            popup.addTo(map.current!);
            setHoveredDoctor(doctor.id);
          } catch (err) {
            console.error('Error showing popup:', err);
          }
        });

        el.addEventListener('mouseleave', () => {
          try {
            popup.remove();
            setHoveredDoctor(null);
          } catch (err) {
            console.error('Error removing popup:', err);
          }
        });

        el.addEventListener('click', () => {
          onDoctorSelect(doctor.id, doctor.source);
        });

        doctorMarkers.current.push(marker);
      } catch (error) {
        console.error('Error adding doctor marker:', error);
      }
    }

    (window as unknown as { connectDoctor?: (id: string, source: string) => void }).connectDoctor =
      (doctorId: string, source: string) => {
        onDoctorSelect(doctorId, source);
      };
  }, [doctors, userLocation, onDoctorSelect]);

  useEffect(() => {
    if (isMapLoaded && map.current) {
      updateMarkers();
    }
  }, [doctors, userLocation, isMapLoaded, updateMarkers]);

  useEffect(() => {
    if (!map.current || !userLocation || !mapInitialized.current || !isMapLoaded) return;

    try {
      map.current.flyTo({
        center: [userLocation.lon, userLocation.lat],
        zoom: 13,
        essential: true,
      });
    } catch (error) {
      console.error('Error flying to user location:', error);
    }
  }, [userLocation, isMapLoaded]);

  const handleRetry = async () => {
    setMapError(null);
    setIsLoading(true);
    notifiedUnavailable.current = false;

    try {
      LocalCache.delete('mapbox-token');
    } catch {
      /* ignore */
    }

    if (map.current) {
      try {
        map.current.remove();
      } catch {
        /* ignore */
      }
      map.current = null;
    }
    mapInitialized.current = false;
    setMapboxToken(null);
    setIsMapLoaded(false);

    const newToken = await getMapboxToken();
    if (!newToken) {
      setIsLoading(false);
      setMapError(
        'No Mapbox token available. Set VITE_MAPBOX_ACCESS_TOKEN or MAPBOX_ACCESS_TOKEN on the API server.',
      );
      notifyUnavailable();
      return;
    }
    setMapboxToken(newToken);
    mapboxgl.accessToken = newToken;
  };

  return (
    <Card className="overflow-hidden h-full border border-gray-200 rounded-md">
      <CardContent className="p-0 h-full relative">
        <div
          className="relative w-full h-full"
          style={{ minHeight: '500px' }}
        >
          {/* Mapbox mutates only this empty div — never put React children inside it */}
          <div
            ref={mapContainer}
            className="absolute inset-0 w-full h-full overflow-hidden rounded-md"
          />
          {isLoading ? (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-gray-50/90">
              <div className="text-center">
                <MapIcon className="h-10 w-10 text-primary/60 mx-auto mb-2 animate-pulse" />
                <p className="text-sm text-gray-600">Loading map...</p>
              </div>
            </div>
          ) : null}

          {mapError ? (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-gray-50">
              <div className="text-center p-4 max-w-md">
                <MapIcon className="h-10 w-10 text-red-400 mx-auto mb-2" />
                <h3 className="text-lg font-medium mb-2">Map unavailable</h3>
                <p className="text-sm text-gray-600 mb-4">{mapError}</p>
                <Button
                  variant="outline"
                  onClick={() => void handleRetry()}
                  className="flex items-center"
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Retry
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="absolute top-3 left-3 max-w-[200px] z-30 bg-white/95 backdrop-blur-sm p-2 rounded-md shadow-sm">
          <h3 className="text-sm font-medium mb-1 flex items-center">
            <MapPin className="h-3 w-3 mr-1" />
            Doctors
          </h3>
          <p className="text-xs text-gray-600 mb-1">{doctors.length} doctors available</p>
          {!useLocationFilter ? (
            <p className="text-xs text-muted-foreground">Location filter off</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
};
