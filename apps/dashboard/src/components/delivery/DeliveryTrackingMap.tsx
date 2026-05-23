/**
 * OpenStreetMap map (Leaflet) — single point or placeholder.
 */

import * as React from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import iconRetina from "leaflet/dist/images/marker-icon-2x.png";
import icon from "leaflet/dist/images/marker-icon.png";
import iconShadow from "leaflet/dist/images/marker-shadow.png";

// Fix default marker paths in Vite bundles.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(L.Icon.Default.prototype as any)._getIconUrl = undefined;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: iconRetina,
  iconUrl: icon,
  iconShadowUrl: iconShadow,
});

export type MapPoint = {
  latitude: number;
  longitude: number;
  label?: string;
};

export interface DeliveryTrackingMapProps {
  point: MapPoint | null;
  className?: string;
  emptyLabel?: string;
}

export function DeliveryTrackingMap({
  point,
  className = "h-56 w-full rounded-md border",
  emptyLabel = "No location on map yet",
}: DeliveryTrackingMapProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const markerRef = React.useRef<L.Marker | null>(null);

  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      zoomControl: true,
      attributionControl: true,
    }).setView([49.6117, 6.1319], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!point) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    const latLng: L.LatLngExpression = [point.latitude, point.longitude];
    if (!markerRef.current) {
      markerRef.current = L.marker(latLng).addTo(map);
    } else {
      markerRef.current.setLatLng(latLng);
    }
    if (point.label) {
      markerRef.current.bindPopup(point.label);
    }
    map.setView(latLng, 14);
  }, [point?.latitude, point?.longitude, point?.label]);

  if (!point) {
    return (
      <div
        className={`flex items-center justify-center bg-muted/40 text-sm text-muted-foreground ${className}`}
        data-testid="delivery-tracking-map-empty"
      >
        {emptyLabel}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      data-testid="delivery-tracking-map"
    />
  );
}
