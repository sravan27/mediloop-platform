import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { DeliveryCourierRosterStatus } from "../types/deliveryGovernance.ts";

type Querier = Pick<QueryRunner, "query">;

export interface DeliveryCourierRow {
  id: string;
  deliveryProviderId: string;
  userId: string;
  membershipId: string | null;
  displayName: string;
  phone: string | null;
  status: DeliveryCourierRosterStatus;
  handlingAckAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export class DeliveryCourierRepository {
  async listForProvider(
    providerId: string,
    runner: Querier = postgresService,
  ): Promise<DeliveryCourierRow[]> {
    const { rows } = await runner.query(
      `SELECT c.id::text AS id,
              c.delivery_provider_id::text AS delivery_provider_id,
              c.user_id::text AS user_id,
              c.membership_id::text AS membership_id,
              c.display_name,
              c.phone,
              c.status,
              c.handling_ack_at,
              c.created_at,
              c.updated_at
         FROM delivery_couriers c
        WHERE c.delivery_provider_id = $1::uuid
          AND c.status != 'terminated'
        ORDER BY c.display_name ASC`,
      [providerId],
    );
    return rows.map((r) => mapRow(r as Record<string, unknown>));
  }

  async findByProviderAndUser(
    providerId: string,
    userId: string,
    runner: Querier = postgresService,
  ): Promise<DeliveryCourierRow | null> {
    const { rows } = await runner.query(
      `SELECT c.id::text AS id,
              c.delivery_provider_id::text AS delivery_provider_id,
              c.user_id::text AS user_id,
              c.membership_id::text AS membership_id,
              c.display_name,
              c.phone,
              c.status,
              c.handling_ack_at,
              c.created_at,
              c.updated_at
         FROM delivery_couriers c
        WHERE c.delivery_provider_id = $1::uuid
          AND c.user_id = $2::uuid
        LIMIT 1`,
      [providerId, userId],
    );
    if (!rows.length) return null;
    return mapRow(rows[0] as Record<string, unknown>);
  }

  async upsertActive(
    input: {
      deliveryProviderId: string;
      userId: string;
      membershipId: string;
      displayName: string;
      phone: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<DeliveryCourierRow> {
    const { rows } = await runner.query(
      `INSERT INTO delivery_couriers (
         delivery_provider_id, user_id, membership_id, display_name, phone, status
       )
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, 'active')
       ON CONFLICT (delivery_provider_id, user_id) DO UPDATE SET
         membership_id = EXCLUDED.membership_id,
         display_name = EXCLUDED.display_name,
         phone = EXCLUDED.phone,
         status = CASE
           WHEN delivery_couriers.status = 'terminated' THEN 'active'
           ELSE delivery_couriers.status
         END
       RETURNING id::text AS id,
                 delivery_provider_id::text AS delivery_provider_id,
                 user_id::text AS user_id,
                 membership_id::text AS membership_id,
                 display_name,
                 phone,
                 status,
                 handling_ack_at,
                 created_at,
                 updated_at`,
      [
        input.deliveryProviderId,
        input.userId,
        input.membershipId,
        input.displayName,
        input.phone,
      ],
    );
    return mapRow(rows[0] as Record<string, unknown>);
  }

  async updateCourier(
    input: {
      deliveryProviderId: string;
      userId: string;
      displayName?: string;
      phone?: string | null;
      status?: DeliveryCourierRosterStatus;
    },
    runner: Querier = postgresService,
  ): Promise<DeliveryCourierRow | null> {
    const { rows } = await runner.query(
      `UPDATE delivery_couriers
          SET display_name = COALESCE($3, display_name),
              phone = COALESCE($4, phone),
              status = COALESCE($5, status)
        WHERE delivery_provider_id = $1::uuid
          AND user_id = $2::uuid
        RETURNING id::text AS id,
                  delivery_provider_id::text AS delivery_provider_id,
                  user_id::text AS user_id,
                  membership_id::text AS membership_id,
                  display_name,
                  phone,
                  status,
                  handling_ack_at,
                  created_at,
                  updated_at`,
      [
        input.deliveryProviderId,
        input.userId,
        input.displayName ?? null,
        input.phone ?? null,
        input.status ?? null,
      ],
    );
    if (!rows.length) return null;
    return mapRow(rows[0] as Record<string, unknown>);
  }

  async acknowledgeHandling(
    providerId: string,
    userId: string,
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE delivery_couriers
          SET handling_ack_at = now()
        WHERE delivery_provider_id = $1::uuid
          AND user_id = $2::uuid`,
      [providerId, userId],
    );
  }
}

function mapRow(row: Record<string, unknown>): DeliveryCourierRow {
  return {
    id: String(row.id),
    deliveryProviderId: String(row.delivery_provider_id),
    userId: String(row.user_id),
    membershipId: row.membership_id == null ? null : String(row.membership_id),
    displayName: String(row.display_name),
    phone: row.phone == null ? null : String(row.phone),
    status: String(row.status) as DeliveryCourierRosterStatus,
    handlingAckAt: toIso(row.handling_ack_at),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

export const deliveryCourierRepository = new DeliveryCourierRepository();
