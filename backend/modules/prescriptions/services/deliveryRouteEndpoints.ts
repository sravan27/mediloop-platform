import type { DeliveryOperationalDbRow } from "../repositories/deliveryRepository.ts";
import type {
  DeliveryRouteEndpoints,
  GeoPoint,
} from "../types/deliveryRouting.ts";

const COORD_KEYS = {
  pickupLat: ["pickupLatitude", "pharmacyLatitude", "originLatitude"],
  pickupLng: ["pickupLongitude", "pharmacyLongitude", "originLongitude"],
  destLat: ["deliveryLatitude", "destinationLatitude", "patientLatitude"],
  destLng: ["deliveryLongitude", "destinationLongitude", "patientLongitude"],
} as const;

function readCoord(
  sources: Record<string, unknown>[],
  latKeys: readonly string[],
  lngKeys: readonly string[],
): GeoPoint | null {
  for (const src of sources) {
    let lat: number | null = null;
    let lng: number | null = null;
    for (const k of latKeys) {
      const v = src[k];
      if (typeof v === "number" && Number.isFinite(v)) lat = v;
      if (typeof v === "string" && v.trim()) {
        const n = Number(v);
        if (Number.isFinite(n)) lat = n;
      }
    }
    for (const k of lngKeys) {
      const v = src[k];
      if (typeof v === "number" && Number.isFinite(v)) lng = v;
      if (typeof v === "string" && v.trim()) {
        const n = Number(v);
        if (Number.isFinite(n)) lng = n;
      }
    }
    if (lat != null && lng != null && lat >= -90 && lat <= 90 && lng >= -180 &&
      lng <= 180) {
      return { latitude: lat, longitude: lng };
    }
  }
  return null;
}

/** Dev fallback when metadata lacks coords (Luxembourg city area). */
export function defaultDevEndpoints(): DeliveryRouteEndpoints {
  return {
    pickup: { latitude: 49.6117, longitude: 6.1319 },
    destination: { latitude: 49.8153, longitude: 6.1296 },
  };
}

export function resolveRouteEndpoints(
  row: DeliveryOperationalDbRow,
): DeliveryRouteEndpoints {
  const sources = [row.packageMetadata, row.delivery.metadata];
  const pickup = readCoord(
    sources,
    COORD_KEYS.pickupLat,
    COORD_KEYS.pickupLng,
  );
  const destination = readCoord(
    sources,
    COORD_KEYS.destLat,
    COORD_KEYS.destLng,
  );

  if (pickup && destination) return { pickup, destination };

  const isDev = (Deno.env.get("NODE_ENV") ?? "development") !== "production";
  if (isDev && (!pickup || !destination)) {
    const dev = defaultDevEndpoints();
    return {
      pickup: pickup ?? dev.pickup,
      destination: destination ?? dev.destination,
    };
  }

  return { pickup, destination };
}

export function buildNavigationLinks(
  destination: GeoPoint | null,
): { googleMapsUrl: string | null; wazeUrl: string | null; destination: GeoPoint | null } {
  if (!destination) {
    return { googleMapsUrl: null, wazeUrl: null, destination: null };
  }
  const { latitude, longitude } = destination;
  return {
    destination,
    googleMapsUrl:
      `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`,
    wazeUrl: `https://waze.com/ul?ll=${latitude},${longitude}&navigate=yes`,
  };
}
