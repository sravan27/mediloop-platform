/** Logistics-only routing / ETA types — no clinical fields. */

export type DeliveryRoutingProviderName = "mock" | "osrm";

export type EtaConfidence = "estimated" | "unavailable";

export type DeliveryEtaStatus =
  | "on_track"
  | "at_risk"
  | "breached"
  | "unavailable";

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface DeliveryRouteEndpoints {
  pickup: GeoPoint | null;
  destination: GeoPoint | null;
}

export interface DeliveryRouteResult {
  distanceMeters: number;
  durationSeconds: number;
  /** ISO arrival from duration + anchor time. */
  estimatedArrivalAt: string;
  routePolyline: string | null;
  provider: DeliveryRoutingProviderName;
  confidence: EtaConfidence;
}

export interface DeliveryRouteEstimateView {
  deliveryId: string;
  estimatedDistanceMeters: number | null;
  estimatedDurationSeconds: number | null;
  estimatedArrivalAt: string | null;
  etaConfidence: EtaConfidence;
  etaStatus: DeliveryEtaStatus;
  routingProvider: DeliveryRoutingProviderName | "unavailable";
  routePolyline: string | null;
  computedAt: string | null;
  /** Human-readable e.g. "Courier arriving in approximately 18 minutes". */
  etaLabel: string | null;
  remainingDistanceMeters: number | null;
  remainingDurationSeconds: number | null;
  navigation: DeliveryNavigationLinks | null;
}

export interface DeliveryNavigationLinks {
  googleMapsUrl: string | null;
  wazeUrl: string | null;
  destination: GeoPoint | null;
}

export interface PatientDeliveryEtaSummary {
  etaConfidence: EtaConfidence;
  etaStatus: DeliveryEtaStatus;
  estimatedArrivalAt: string | null;
  etaLabel: string | null;
  remainingDurationSeconds: number | null;
}
