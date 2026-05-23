import type { DeliveryRoutingProvider } from "./deliveryRoutingProvider.ts";
import type {
  DeliveryRouteResult,
  GeoPoint,
} from "../../types/deliveryRouting.ts";

/** Haversine distance in meters. */
function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** ~30 km/h average for urban courier mock. */
const MOCK_SPEED_MPS = 30 / 3.6;

export class MockDeliveryRoutingProvider implements DeliveryRoutingProvider {
  readonly name = "mock" as const;

  async getRoute(
    origin: GeoPoint,
    destination: GeoPoint,
    anchorAt?: string,
  ): Promise<DeliveryRouteResult> {
    const meters = Math.max(500, Math.round(distanceMeters(origin, destination)));
    const durationSeconds = Math.max(
      120,
      Math.round(meters / MOCK_SPEED_MPS),
    );
    const anchor = anchorAt ? Date.parse(anchorAt) : Date.now();
    const estimatedArrivalAt = new Date(anchor + durationSeconds * 1000)
      .toISOString();

    return {
      distanceMeters: meters,
      durationSeconds,
      estimatedArrivalAt,
      routePolyline: null,
      provider: "mock",
      confidence: "estimated",
    };
  }
}

export const mockDeliveryRoutingProvider = new MockDeliveryRoutingProvider();
