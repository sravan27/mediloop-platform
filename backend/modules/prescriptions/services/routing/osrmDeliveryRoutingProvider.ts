import type { DeliveryRoutingProvider } from "./deliveryRoutingProvider.ts";
import type {
  DeliveryRouteResult,
  GeoPoint,
} from "../../types/deliveryRouting.ts";

type OsrmRouteResponse = {
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: string;
  }>;
  code?: string;
};

export class OsrmDeliveryRoutingProvider implements DeliveryRoutingProvider {
  readonly name = "osrm" as const;

  constructor(private readonly baseUrl: string) {}

  async getRoute(
    origin: GeoPoint,
    destination: GeoPoint,
    anchorAt?: string,
  ): Promise<DeliveryRouteResult> {
    const base = this.baseUrl.replace(/\/$/, "");
    const path =
      `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
    const url =
      `${base}/route/v1/driving/${path}?overview=full&geometries=polyline`;

    const res = await fetch(url, { method: "GET" });
    if (!res.ok) {
      throw new Error(`OSRM HTTP ${res.status}`);
    }

    const body = await res.json() as OsrmRouteResponse;
    const route = body.routes?.[0];
    if (!route || typeof route.distance !== "number" ||
      typeof route.duration !== "number") {
      throw new Error("OSRM returned no route");
    }

    const durationSeconds = Math.max(60, Math.round(route.duration));
    const anchor = anchorAt ? Date.parse(anchorAt) : Date.now();
    const estimatedArrivalAt = new Date(anchor + durationSeconds * 1000)
      .toISOString();

    return {
      distanceMeters: Math.round(route.distance),
      durationSeconds,
      estimatedArrivalAt,
      routePolyline: typeof route.geometry === "string" ? route.geometry : null,
      provider: "osrm",
      confidence: "estimated",
    };
  }
}
