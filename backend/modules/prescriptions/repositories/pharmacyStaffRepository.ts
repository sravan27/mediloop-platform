import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";

type Querier = Pick<QueryRunner, "query">;

export interface PharmacyStaffMember {
  userId: string;
  role: string;
}

/**
 * Active pharmacy workspace members for notification fan-out.
 * Reads `public.user_tenants` (Option C membership table).
 */
export class PharmacyStaffRepository {
  async listActiveStaffForTenant(
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyStaffMember[]> {
    const { rows } = await runner.query(
      `SELECT
         ut.user_id::text AS user_id,
         LOWER(ut.role)  AS role
       FROM public.user_tenants ut
       WHERE ut.tenant_id = $1
         AND ut.is_active = true
         AND LOWER(ut.role) IN ('pharmacist', 'pharmacy_owner')`,
      [pharmacyTenantId],
    );
    return (rows as Record<string, unknown>[]).map((row) => ({
      userId: String(row.user_id),
      role: String(row.role),
    }));
  }
}

export const pharmacyStaffRepository = new PharmacyStaffRepository();
