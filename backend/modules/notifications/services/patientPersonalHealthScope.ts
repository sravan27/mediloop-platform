import { postgresService } from "../../../shared/services/postgresService.ts";
import type { NotificationScopeInsert } from "./persistNotificationAndPushHelpers.ts";

/**
 * Resolves Option C `personal_health` scope for in-app notifications to a patient.
 * Returns null if the patient has no personal_health tenant / membership row yet.
 */
export async function resolvePersonalHealthNotificationScope(
  patientUserId: string,
): Promise<NotificationScopeInsert | null> {
  const r = await postgresService.query(
    `SELECT pht.tenant_id::text AS tenant_id, ut.id::text AS membership_id
     FROM public.personal_health_tenants pht
     INNER JOIN public.user_tenants ut
       ON ut.user_id = pht.user_id AND ut.tenant_id = pht.tenant_id
     WHERE pht.user_id = $1::uuid
     LIMIT 1`,
    [patientUserId],
  );
  const row = r.rows[0] as
    | { tenant_id?: string; membership_id?: string }
    | undefined;
  if (!row?.tenant_id || !row?.membership_id) return null;
  return {
    kind: "personal_health",
    scope_tenant_id: row.tenant_id,
    scope_membership_id: row.membership_id,
  };
}
