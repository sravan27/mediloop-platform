import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";

type Querier = Pick<QueryRunner, "query">;

export class SupplierMarketplaceEntitlementGrantRepository {
  async hasManualGrant(
    supplierTenantId: string,
    runner: Querier = postgresService,
  ): Promise<boolean> {
    const { rows } = await runner.query(
      `SELECT 1
         FROM supplier_marketplace_entitlement_grants
        WHERE supplier_tenant_id = $1
        LIMIT 1`,
      [supplierTenantId],
    );
    return rows.length > 0;
  }
}

export const supplierMarketplaceEntitlementGrantRepository =
  new SupplierMarketplaceEntitlementGrantRepository();
