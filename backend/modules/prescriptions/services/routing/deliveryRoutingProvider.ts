import type {
  DeliveryRouteResult,
  DeliveryRoutingProviderName,
  GeoPoint,
} from "../../types/deliveryRouting.ts";

export interface DeliveryRoutingProvider {
  readonly name: DeliveryRoutingProviderName;
  getRoute(
    origin: GeoPoint,
    destination: GeoPoint,
    anchorAt?: string,
  ): Promise<DeliveryRouteResult>;
}

export function getEta(
  provider: DeliveryRoutingProvider,
  origin: GeoPoint,
  destination: GeoPoint,
  anchorAt?: string,
): Promise<DeliveryRouteResult> {
  return provider.getRoute(origin, destination, anchorAt);
}

export function getDistance(
  provider: DeliveryRoutingProvider,
  origin: GeoPoint,
  destination: GeoPoint,
): Promise<number> {
  return provider.getRoute(origin, destination).then((r) => r.distanceMeters);
}
