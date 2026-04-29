/**
 * Persist an in-app notification (Option C `public.notifications`) and push to
 * any in-process WebSocket connections for the recipient.
 *
 * Use this for synchronous, request-path delivery (bell + history). For FCM,
 * delayed sends, or cross-process fan-out, use `notificationService` (BullMQ)
 * in addition or instead.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import { sendNotificationToUser } from "../websocket/notificationHandler.ts";
import {
  enrichNotificationDataWithScope,
  type NotificationScopeInsert,
  scopeInsertToDbColumns,
} from "./persistNotificationAndPushHelpers.ts";

export type { NotificationScopeInsert } from "./persistNotificationAndPushHelpers.ts";
export {
  enrichNotificationDataWithScope,
  scopeInsertToDbColumns,
} from "./persistNotificationAndPushHelpers.ts";

export interface PersistNotificationAndPushParams {
  recipientUserId: string;
  title: string;
  body: string;
  /** Stored as JSONB; `scope_type` is merged in for client mark-read + WS payloads. */
  data: Record<string, unknown>;
  event_type: string;
  scope: NotificationScopeInsert;
  channels?: string[];
  contains_sensitive_health_data?: boolean;
  priority?: string;
}

export async function persistNotificationAndPush(
  params: PersistNotificationAndPushParams,
): Promise<{ id: string | null; ws: ReturnType<typeof sendNotificationToUser> }> {
  const cols = scopeInsertToDbColumns(params.scope);
  const dataForStore = enrichNotificationDataWithScope(
    params.data,
    cols.scope_type,
  );
  const body = params.body;
  const body_preview = body.length > 280 ? body.slice(0, 280) : body;
  const channels = params.channels ?? ["websocket", "database"];
  const priority = params.priority ?? "default";
  const sensitive = params.contains_sensitive_health_data ?? false;

  const ins = await postgresService.query(
    `INSERT INTO public.notifications (
       user_id, tenant_id, title, body, body_preview, data, channels, topic, priority, actions, sent_at,
       scope_type, scope_tenant_id, scope_membership_id, workspace_kind, status,
       contains_sensitive_health_data, event_type
     ) VALUES (
       $1::uuid, NULL, $2, $3, $4, $5::jsonb,
       $6::text[], NULL, $7, NULL, NOW(),
       $8, $9::uuid, $10::uuid, $11, 'unread',
       $12, $13
     )
     RETURNING id::text AS id`,
    [
      params.recipientUserId,
      params.title,
      body,
      body_preview,
      JSON.stringify(dataForStore),
      channels,
      priority,
      cols.scope_type,
      cols.scope_tenant_id,
      cols.scope_membership_id,
      cols.workspace_kind,
      sensitive,
      params.event_type,
    ],
  );

  const nid = (ins.rows[0] as { id?: string } | undefined)?.id ?? null;

  const ws = sendNotificationToUser(params.recipientUserId, {
    id: nid ?? undefined,
    title: params.title,
    body: params.body,
    data: {
      ...dataForStore,
      ...(nid ? { notificationId: nid } : {}),
    },
    sentAt: new Date().toISOString(),
  });

  return { id: nid, ws };
}
