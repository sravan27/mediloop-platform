/**
 * Browser geolocation → POST /api/delivery/orders/:id/location
 */

import * as React from "react";

import { postDeliveryLocation } from "@/services/deliveryApi";
import type { DeliveryStatus } from "@/services/ordersApi";

const TERMINAL: DeliveryStatus[] = [
  "delivered",
  "failed",
  "returned_to_pharmacy",
];

const ACTIVE: DeliveryStatus[] = ["assigned", "picked_up", "in_transit"];

export function isDeliveryStatusActiveForTracking(
  status: DeliveryStatus,
  assignmentConfirmed: boolean,
): boolean {
  if (TERMINAL.includes(status)) return false;
  if (status === "assigned") return assignmentConfirmed;
  return ACTIVE.includes(status);
}

export type LiveTrackingState = {
  isTracking: boolean;
  permissionDenied: boolean;
  lastError: string | null;
  lastSentAt: string | null;
};

export function useDeliveryLiveTracking(input: {
  deliveryId: string;
  enabled: boolean;
  assignmentConfirmed: boolean;
  deliveryStatus: DeliveryStatus;
  intervalMs?: number;
  minMoveMeters?: number;
}) {
  const {
    deliveryId,
    enabled,
    assignmentConfirmed,
    deliveryStatus,
    intervalMs = 15_000,
    minMoveMeters = 25,
  } = input;

  const [isTracking, setIsTracking] = React.useState(false);
  const [permissionDenied, setPermissionDenied] = React.useState(false);
  const [lastError, setLastError] = React.useState<string | null>(null);
  const [lastSentAt, setLastSentAt] = React.useState<string | null>(null);

  const watchIdRef = React.useRef<number | null>(null);
  const intervalRef = React.useRef<number | null>(null);
  const lastPosRef = React.useRef<GeolocationPosition | null>(null);

  const canTrack = enabled &&
    isDeliveryStatusActiveForTracking(deliveryStatus, assignmentConfirmed);

  const sendPosition = React.useCallback(
    async (position: GeolocationPosition) => {
      const prev = lastPosRef.current;
      if (prev) {
        const d = haversineMeters(
          prev.coords.latitude,
          prev.coords.longitude,
          position.coords.latitude,
          position.coords.longitude,
        );
        if (d < minMoveMeters) return;
      }
      lastPosRef.current = position;
      try {
        await postDeliveryLocation(deliveryId, {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy ?? null,
          heading: position.coords.heading ?? null,
          speedMps: position.coords.speed ?? null,
          recordedAt: new Date(position.timestamp).toISOString(),
        });
        setLastSentAt(new Date().toISOString());
        setLastError(null);
      } catch (err) {
        setLastError(err instanceof Error ? err.message : "Failed to send location");
      }
    },
    [deliveryId, minMoveMeters],
  );

  const stopTracking = React.useCallback(() => {
    setIsTracking(false);
    if (watchIdRef.current != null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (intervalRef.current != null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const startTracking = React.useCallback(() => {
    if (!canTrack || !navigator.geolocation) {
      setLastError("Geolocation is not available in this browser.");
      return;
    }
    setPermissionDenied(false);
    setLastError(null);
    setIsTracking(true);

    navigator.geolocation.getCurrentPosition(
      (pos) => void sendPosition(pos),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) setPermissionDenied(true);
        setLastError(err.message);
        setIsTracking(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => void sendPosition(pos),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setPermissionDenied(true);
          stopTracking();
        }
        setLastError(err.message);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );

    intervalRef.current = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (pos) => void sendPosition(pos),
        () => {},
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
      );
    }, intervalMs);
  }, [canTrack, intervalMs, sendPosition, stopTracking]);

  React.useEffect(() => {
    if (!canTrack && isTracking) stopTracking();
  }, [canTrack, isTracking, stopTracking]);

  React.useEffect(() => () => stopTracking(), [stopTracking]);

  return {
    canTrack,
    isTracking,
    permissionDenied,
    lastError,
    lastSentAt,
    startTracking,
    stopTracking,
  };
}

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
