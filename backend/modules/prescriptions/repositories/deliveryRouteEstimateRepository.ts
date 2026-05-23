import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  DeliveryEtaStatus,
  DeliveryRoutingProviderName,
  EtaConfidence,
  GeoPoint,
} from "../types/deliveryRouting.ts";

type Querier = Pick<QueryRunner, "query">;

export interface DeliveryRouteEstimateRow {
  deliveryId: string;
  originLatitude: number;
  originLongitude: number;
  destinationLatitude: number;
  destinationLongitude: number;
  estimatedDistanceMeters: number;
  estimatedDurationSeconds: number;
  estimatedArrivalAt: string;
  etaConfidence: EtaConfidence;
  etaStatus: DeliveryEtaStatus;
  routingProvider: string;
  routePolyline: string | null;
  computedAt: string;
  updatedAt: string;
}

export interface UpsertRouteEstimateInput {
  deliveryId: string;
  origin: GeoPoint;
  destination: GeoPoint;
  estimatedDistanceMeters: number;
  estimatedDurationSeconds: number;
  estimatedArrivalAt: string;
  etaConfidence: EtaConfidence;
  etaStatus: DeliveryEtaStatus;
  routingProvider: DeliveryRoutingProviderName;
  routePolyline: string | null;
}

function mapRow(row: Record<string, unknown>): DeliveryRouteEstimateRow {
  return {
    deliveryId: String(row.delivery_id),
    originLatitude: Number(row.origin_latitude),
    originLongitude: Number(row.origin_longitude),
    destinationLatitude: Number(row.destination_latitude),
    destinationLongitude: Number(row.destination_longitude),
    estimatedDistanceMeters: Number(row.estimated_distance_meters),
    estimatedDurationSeconds: Number(row.estimated_duration_seconds),
    estimatedArrivalAt: String(row.estimated_arrival_at),
    etaConfidence: String(row.eta_confidence) as EtaConfidence,
    etaStatus: String(row.eta_status) as DeliveryEtaStatus,
    routingProvider: String(row.routing_provider),
    routePolyline: row.route_polyline == null
      ? null
      : String(row.route_polyline),
    computedAt: String(row.computed_at),
    updatedAt: String(row.updated_at),
  };
}

export class DeliveryRouteEstimateRepository {
  async findByDeliveryId(
    deliveryId: string,
    runner: Querier = postgresService,
  ): Promise<DeliveryRouteEstimateRow | null> {
    const { rows } = await runner.query(
      `SELECT delivery_id::text AS delivery_id,
              origin_latitude,
              origin_longitude,
              destination_latitude,
              destination_longitude,
              estimated_distance_meters,
              estimated_duration_seconds,
              estimated_arrival_at,
              eta_confidence,
              eta_status,
              routing_provider,
              route_polyline,
              computed_at,
              updated_at
         FROM delivery_route_estimates
        WHERE delivery_id = $1::uuid`,
      [deliveryId],
    );
    if (!rows.length) return null;
    return mapRow(rows[0] as Record<string, unknown>);
  }

  async upsert(
    input: UpsertRouteEstimateInput,
    runner: Querier = postgresService,
  ): Promise<DeliveryRouteEstimateRow> {
    const { rows } = await runner.query(
      `INSERT INTO delivery_route_estimates (
         delivery_id,
         origin_latitude,
         origin_longitude,
         destination_latitude,
         destination_longitude,
         estimated_distance_meters,
         estimated_duration_seconds,
         estimated_arrival_at,
         eta_confidence,
         eta_status,
         routing_provider,
         route_polyline,
         computed_at,
         updated_at
       )
       VALUES (
         $1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now(), now()
       )
       ON CONFLICT (delivery_id) DO UPDATE SET
         origin_latitude = EXCLUDED.origin_latitude,
         origin_longitude = EXCLUDED.origin_longitude,
         destination_latitude = EXCLUDED.destination_latitude,
         destination_longitude = EXCLUDED.destination_longitude,
         estimated_distance_meters = EXCLUDED.estimated_distance_meters,
         estimated_duration_seconds = EXCLUDED.estimated_duration_seconds,
         estimated_arrival_at = EXCLUDED.estimated_arrival_at,
         eta_confidence = EXCLUDED.eta_confidence,
         eta_status = EXCLUDED.eta_status,
         routing_provider = EXCLUDED.routing_provider,
         route_polyline = EXCLUDED.route_polyline,
         computed_at = now(),
         updated_at = now()
       RETURNING delivery_id::text AS delivery_id,
                 origin_latitude,
                 origin_longitude,
                 destination_latitude,
                 destination_longitude,
                 estimated_distance_meters,
                 estimated_duration_seconds,
                 estimated_arrival_at,
                 eta_confidence,
                 eta_status,
                 routing_provider,
                 route_polyline,
                 computed_at,
                 updated_at`,
      [
        input.deliveryId,
        input.origin.latitude,
        input.origin.longitude,
        input.destination.latitude,
        input.destination.longitude,
        input.estimatedDistanceMeters,
        input.estimatedDurationSeconds,
        input.estimatedArrivalAt,
        input.etaConfidence,
        input.etaStatus,
        input.routingProvider,
        input.routePolyline,
      ],
    );
    return mapRow(rows[0] as Record<string, unknown>);
  }

  async upsertUnavailable(
    deliveryId: string,
    runner: Querier = postgresService,
  ): Promise<DeliveryRouteEstimateRow> {
    const now = new Date().toISOString();
    return await this.upsert({
      deliveryId,
      origin: { latitude: 0, longitude: 0 },
      destination: { latitude: 0, longitude: 0 },
      estimatedDistanceMeters: 0,
      estimatedDurationSeconds: 0,
      estimatedArrivalAt: now,
      etaConfidence: "unavailable",
      etaStatus: "unavailable",
      routingProvider: "mock",
      routePolyline: null,
    }, runner);
  }
}

export const deliveryRouteEstimateRepository =
  new DeliveryRouteEstimateRepository();
