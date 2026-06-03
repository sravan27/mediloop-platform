/**
 * Phase 2 — clinical direct messaging: notify the other party via scoped in-app row + WS.
 * Does not enqueue FCM here (optional later via notification queue).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { persistNotificationAndPush } from "../../notifications/services/persistNotificationAndPush.ts";
import type { NotificationScopeInsert } from "../../notifications/services/persistNotificationAndPushHelpers.ts";

async function senderDisplayName(senderId: string): Promise<string> {
  const r = await postgresService.query(
    `SELECT COALESCE(NULLIF(TRIM(full_name), ''), NULLIF(TRIM(email), ''), 'Someone') AS n
       FROM auth.users WHERE id = $1::uuid LIMIT 1`,
    [senderId],
  );
  return r.rows.length ? String((r.rows[0] as { n?: unknown }).n ?? "Someone") : "Someone";
}

function buildDirectMessageTitle(
  senderName: string,
  conversationContext?: "doctor_patient" | "pharmacist_patient",
): string {
  if (conversationContext === "pharmacist_patient") {
    return `New message from pharmacist ${senderName}`;
  }
  return `New message from ${senderName}`;
}

async function resolvePersonalHealthScope(
  patientUserId: string,
): Promise<{ tenantId: string; membershipId: string } | null> {
  const r = await postgresService.query(
    `SELECT p.tenant_id::text AS tid, ut.id::text AS mid
       FROM public.personal_health_tenants p
       INNER JOIN public.user_tenants ut
         ON ut.tenant_id = p.tenant_id AND ut.user_id = p.user_id
       WHERE p.user_id = $1::uuid AND ut.status = 'active'
       LIMIT 1`,
    [patientUserId],
  );
  if (!r.rows.length) return null;
  const row = r.rows[0] as { tid?: unknown; mid?: unknown };
  const tid = row.tid != null ? String(row.tid) : "";
  const mid = row.mid != null ? String(row.mid) : "";
  if (!tid || !mid) return null;
  return { tenantId: tid, membershipId: mid };
}

async function resolveTenantMembership(
  professionalUserId: string,
  tenantId: string,
): Promise<string | null> {
  const r = await postgresService.query(
    `SELECT ut.id::text AS mid
       FROM public.user_tenants ut
       WHERE ut.user_id = $1::uuid AND ut.tenant_id = $2::uuid AND ut.status = 'active'
       LIMIT 1`,
    [professionalUserId, tenantId],
  );
  return r.rows.length ? String((r.rows[0] as { mid?: unknown }).mid ?? "") : null;
}

export async function notifyRecipientOfClinicalDirectMessage(params: {
  conversationId: string;
  tenantId: string;
  senderId: string;
  recipientId: string;
  recipientIsProfessional: boolean;
  preview: string;
  conversationContext?: "doctor_patient" | "pharmacist_patient";
}): Promise<void> {
  const senderName = await senderDisplayName(params.senderId);
  const title = buildDirectMessageTitle(senderName, params.conversationContext);
  const preview = params.preview.trim();
  const body =
    preview.length > 180 ? `${preview.slice(0, 177)}…` : preview;

  let scope: NotificationScopeInsert;
  if (params.recipientIsProfessional) {
    const mid = await resolveTenantMembership(params.recipientId, params.tenantId);
    if (!mid) {
      console.warn(
        "[clinical-dm-notify] skip: no active tenant membership",
        params.recipientId,
        params.tenantId,
      );
      return;
    }
    scope = {
      kind: "tenant",
      scope_tenant_id: params.tenantId,
      scope_membership_id: mid,
    };
  } else {
    const ph = await resolvePersonalHealthScope(params.recipientId);
    if (!ph) {
      console.warn(
        "[clinical-dm-notify] skip: no personal_health scope",
        params.recipientId,
      );
      return;
    }
    scope = {
      kind: "personal_health",
      scope_tenant_id: ph.tenantId,
      scope_membership_id: ph.membershipId,
    };
  }

  await persistNotificationAndPush({
    recipientUserId: params.recipientId,
    title,
    body,
    data: {
      type: "clinical_direct_message",
      conversation_id: params.conversationId,
      sender_user_id: params.senderId,
    },
    event_type: "clinical_direct_message",
    scope,
    channels: ["websocket", "database"],
    contains_sensitive_health_data: true,
    priority: "default",
  });
}
