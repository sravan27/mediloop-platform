import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { DeliveryLocationPoint } from "../types/deliveryLocationTracking.ts";

type Querier = Pick<QueryRunner, "query">;

export interface InsertDeliveryLocationInput {
  deliveryId: string;
  deliveryProviderTenantId: string;
  courierUserId: string;
  courierMembershipId: string | null;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  heading: number | null;
  speedMps: number | null;
  recordedAt: string;
}

function rowToPoint(row: Record<string, unknown>): DeliveryLocationPoint {
  return {
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    accuracyMeters: row.accuracy_meters == null
      ? null
      : Number(row.accuracy_meters),
    heading: row.heading == null ? null : Number(row.heading),
    speedMps: row.speed_mps == null ? null : Number(row.speed_mps),
    recordedAt: String(row.recorded_at),
  };
}

export class DeliveryLocationUpdateRepository {
  async insert(
    input: InsertDeliveryLocationInput,
    runner: Querier = postgresService,
  ): Promise<DeliveryLocationPoint> {
    const { rows } = await runner.query(
      `INSERT INTO delivery_location_updates (
         delivery_id,
         delivery_provider_tenant_id,
         courier_user_id,
         courier_membership_id,
         latitude,
         longitude,
         accuracy_meters,
         heading,
         speed_mps,
         recorded_at
       )
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10)
       RETURNING latitude,
                 longitude,
                 accuracy_meters,
                 heading,
                 speed_mps,
                 recorded_at`,
      [
        input.deliveryId,
        input.deliveryProviderTenantId,
        input.courierUserId,
        input.courierMembershipId,
        input.latitude,
        input.longitude,
        input.accuracyMeters,
        input.heading,
        input.speedMps,
        input.recordedAt,
      ],
    );
    return rowToPoint(rows[0] as Record<string, unknown>);
  }

  async findLatestByDeliveryId(
    deliveryId: string,
    runner: Querier = postgresService,
  ): Promise<DeliveryLocationPoint | null> {
    const { rows } = await runner.query(
      `SELECT latitude,
              longitude,
              accuracy_meters,
              heading,
              speed_mps,
              recorded_at
         FROM delivery_location_updates
        WHERE delivery_id = $1::uuid
        ORDER BY recorded_at DESC
        LIMIT 1`,
      [deliveryId],
    );
    if (!rows.length) return null;
    return rowToPoint(rows[0] as Record<string, unknown>);
  }

  async listRecentByDeliveryId(
    deliveryId: string,
    limit: number,
    runner: Querier = postgresService,
  ): Promise<DeliveryLocationPoint[]> {
    const capped = Math.min(Math.max(limit, 1), 100);
    const { rows } = await runner.query(
      `SELECT latitude,
              longitude,
              accuracy_meters,
              heading,
              speed_mps,
              recorded_at
         FROM delivery_location_updates
        WHERE delivery_id = $1::uuid
        ORDER BY recorded_at DESC
        LIMIT $2`,
      [deliveryId, capped],
    );
    return rows.map((r) => rowToPoint(r as Record<string, unknown>));
  }
}

export const deliveryLocationUpdateRepository =
  new DeliveryLocationUpdateRepository();
