import { postgresService } from "../../../shared/services/postgresService.ts";

/**
 * Narrow read-only helpers that the prescription-routing service
 * needs in order to validate the patient-controlled flow without
 * pulling in heavy auth / tenant modules.
 *
 * Two responsibilities, kept in a single file because each is one
 * SQL statement and both are routing-only consumers:
 *
 *   - `userPreferencesRepository.findPreferredPharmacyTenantId(userId)`
 *     Reads `auth.users.preferred_pharmacy_tenant_id` for the
 *     default-pharmacy fallback.
 *
 *   - `tenantsLookupRepository.isActivePharmacyTenant(tenantId)`
 *     Validates the override or default points to a real, active
 *     pharmacy tenant (`tenant_type = 'pharmacy' AND is_active`).
 *
 * If a future user-preferences feature needs more columns, promote
 * the first repo into `backend/modules/auth/repositories/`. Same for
 * tenant lookups → a generic `tenantsRepository`.
 */

export class UserPreferencesRepository {
  /**
   * Returns the patient's stored default-pharmacy tenant id, or
   * `null` if none has been chosen. The column has a FK to
   * `public.tenants` with `ON DELETE SET NULL`, so a deleted
   * pharmacy disappears from the preference silently.
   */
  async findPreferredPharmacyTenantId(
    userId: string,
  ): Promise<string | null> {
    const { rows } = await postgresService.query(
      `SELECT preferred_pharmacy_tenant_id::text AS preferred_pharmacy_tenant_id
         FROM auth.users
        WHERE id = $1
        LIMIT 1`,
      [userId],
    );
    if (rows.length === 0) return null;
    const row = rows[0] as { preferred_pharmacy_tenant_id: string | null };
    return row.preferred_pharmacy_tenant_id ?? null;
  }
}

export class TenantsLookupRepository {
  /**
   * True iff the tenant exists, is flagged active, and is typed as a
   * pharmacy tenant. The service uses this to validate both the
   * patient's explicit override and their stored default.
   */
  async isActivePharmacyTenant(tenantId: string): Promise<boolean> {
    const { rows } = await postgresService.query(
      `SELECT 1
         FROM public.tenants
        WHERE id = $1
          AND tenant_type = 'pharmacy'
          AND is_active = true
        LIMIT 1`,
      [tenantId],
    );
    return rows.length > 0;
  }

  async findPharmacyDisplayName(tenantId: string): Promise<string | null> {
    const { rows } = await postgresService.query(
      `SELECT name
         FROM public.tenants
        WHERE id = $1
          AND tenant_type = 'pharmacy'
        LIMIT 1`,
      [tenantId],
    );
    if (!rows.length) return null;
    const name = (rows[0] as { name?: string | null }).name;
    return name?.trim() ? name.trim() : null;
  }
}

export const userPreferencesRepository = new UserPreferencesRepository();
export const tenantsLookupRepository = new TenantsLookupRepository();
