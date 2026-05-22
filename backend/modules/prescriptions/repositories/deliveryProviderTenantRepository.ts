import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";

type Querier = Pick<QueryRunner, "query">;

export type DeliveryProviderTenantStatus = "pending" | "active" | "suspended";

export interface DeliveryProviderTenantRow {
  tenantId: string;
  deliveryProviderId: string;
  status: DeliveryProviderTenantStatus;
}

export class DeliveryProviderTenantRepository {
  async findByTenantId(
    tenantId: string,
    runner: Querier = postgresService,
  ): Promise<DeliveryProviderTenantRow | null> {
    const { rows } = await runner.query(
      `SELECT tenant_id::text AS tenant_id,
              delivery_provider_id::text AS delivery_provider_id,
              status
         FROM delivery_provider_tenants
        WHERE tenant_id = $1::uuid
        LIMIT 1`,
      [tenantId],
    );
    if (!rows.length) return null;
    const row = rows[0] as Record<string, unknown>;
    return {
      tenantId: String(row.tenant_id),
      deliveryProviderId: String(row.delivery_provider_id),
      status: String(row.status) as DeliveryProviderTenantStatus,
    };
  }
}

export const deliveryProviderTenantRepository =
  new DeliveryProviderTenantRepository();
