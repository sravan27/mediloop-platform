import type { Notification } from "@/types/notifications";
import type {
  ApiNotificationRow,
  NotificationInboxScope,
} from "@/services/notificationsApi";

function apiHistoryRowIsRead(row: ApiNotificationRow): boolean {
  const r = row as Record<string, unknown>;
  const readAt = r.read_at ?? r.readAt;
  if (readAt == null || readAt === false) return false;
  if (typeof readAt === "boolean") return readAt;
  if (typeof readAt === "string") {
    const t = readAt.trim();
    if (t.length === 0 || t.startsWith("0001-01-01")) return false;
    return true;
  }
  const st = r.status ?? r.notification_status;
  if (typeof st === "string" && st.toLowerCase() === "read") return true;
  return false;
}

function parseNotificationDataField(raw: unknown): Record<string, unknown> {
  if (raw == null) return {};
  if (typeof raw === "string") {
    const t = raw.trim();
    if (!t) return {};
    try {
      const parsed = JSON.parse(t) as unknown;
      if (parsed != null && typeof parsed === "object" && !Array.isArray(parsed)) {
        return { ...(parsed as Record<string, unknown>) };
      }
    } catch {
      return {};
    }
    return {};
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return { ...(raw as Record<string, unknown>) };
  }
  return {};
}

const PRESCRIPTION_LIFECYCLE_TYPES = new Set([
  "prescription.signed",
  "prescription.routed_to_pharmacy",
]);

const PRESCRIPTION_DOCUMENT_TYPES = new Set([
  "prescription.doctor_attested",
  "prescription.doctor_attestation_declined",
]);

const ORDER_PAYMENT_KINDS = new Set([
  "order.payment_request",
  "order.payment_renewal",
]);

const ORDER_PAYMENT_EVENT_TYPES = new Set([
  "order.payment_requested",
  "order.payment_session_renewed",
]);

/** Resolve prescription document UUID from persisted notification `data` / `meta`. */
export function prescriptionDocumentIdFromNotificationMeta(
  meta: Record<string, unknown> | undefined,
): string {
  if (!meta) return "";
  const v = meta.prescriptionDocumentId ?? meta.prescription_document_id;
  if (typeof v === "string" && v.trim().length > 0) return v.trim();
  return "";
}

/** Resolve prescription UUID from persisted notification `data` / `meta`. */
export function prescriptionIdFromNotificationMeta(
  meta: Record<string, unknown> | undefined,
): string {
  if (!meta) return "";
  const v = meta.prescriptionId ?? meta.prescription_id;
  if (typeof v === "string" && v.trim().length > 0) return v.trim();
  return "";
}

/** Resolve pharmacy inbox UUID from notification `data` / `meta`. */
export function inboxIdFromNotificationMeta(
  meta: Record<string, unknown> | undefined,
): string {
  if (!meta) return "";
  const v = meta.inboxId ?? meta.inbox_id;
  if (typeof v === "string" && v.trim().length > 0) return v.trim();
  return "";
}

export function orderIdFromNotificationMeta(
  meta: Record<string, unknown> | undefined,
): string {
  if (!meta) return "";
  const v = meta.orderId ?? meta.order_id;
  if (typeof v === "string" && v.trim().length > 0) return v.trim();
  return "";
}

export function checkoutUrlFromNotificationMeta(
  meta: Record<string, unknown> | undefined,
): string {
  if (!meta) return "";
  const v = meta.checkoutUrl ?? meta.checkout_url;
  if (typeof v === "string" && v.trim().length > 0) return v.trim();
  return "";
}

export function isOrderPaymentNotification(
  notificationType: string,
  meta: Record<string, unknown> | undefined,
): boolean {
  if (notificationType === "order_payment") return true;
  if (ORDER_PAYMENT_EVENT_TYPES.has(notificationType)) return true;
  const eventType =
    typeof meta?.eventType === "string" ? meta.eventType.trim() : "";
  if (ORDER_PAYMENT_EVENT_TYPES.has(eventType)) return true;
  const kind = typeof meta?.kind === "string" ? meta.kind.trim() : "";
  if (ORDER_PAYMENT_KINDS.has(kind)) return true;
  const dataType = typeof meta?.type === "string" ? meta.type.trim() : "";
  return ORDER_PAYMENT_KINDS.has(dataType) ||
    ORDER_PAYMENT_EVENT_TYPES.has(dataType);
}

export function isPrescriptionLifecycleNotification(
  notificationType: string,
  meta: Record<string, unknown> | undefined,
): boolean {
  if (PRESCRIPTION_LIFECYCLE_TYPES.has(notificationType)) return true;
  if (PRESCRIPTION_DOCUMENT_TYPES.has(notificationType)) return true;
  const eventType =
    typeof meta?.eventType === "string" ? meta.eventType.trim() : "";
  if (PRESCRIPTION_LIFECYCLE_TYPES.has(eventType)) return true;
  if (PRESCRIPTION_DOCUMENT_TYPES.has(eventType)) return true;
  const kind = typeof meta?.kind === "string" ? meta.kind.trim() : "";
  return PRESCRIPTION_LIFECYCLE_TYPES.has(kind) ||
    PRESCRIPTION_DOCUMENT_TYPES.has(kind);
}

export function isPrescriptionDocumentNotification(
  notificationType: string,
  meta: Record<string, unknown> | undefined,
): boolean {
  if (PRESCRIPTION_DOCUMENT_TYPES.has(notificationType)) return true;
  const eventType =
    typeof meta?.eventType === "string" ? meta.eventType.trim() : "";
  if (PRESCRIPTION_DOCUMENT_TYPES.has(eventType)) return true;
  const kind = typeof meta?.type === "string" ? meta.type.trim() : "";
  return PRESCRIPTION_DOCUMENT_TYPES.has(kind);
}

/** Resolve teleconsultation UUID from persisted notification `data` / `meta`. */
export function teleconsultationIdFromNotificationMeta(
  meta: Record<string, unknown> | undefined,
): string {
  if (!meta) return "";
  const v = meta.teleconsultation_id ?? meta.teleconsultationId;
  if (typeof v === "string" && v.trim().length > 0) return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

/** Map API history row → in-app `Notification` (scope in `meta` for mark-read). */
export function mapApiRowToNotification(
  row: ApiNotificationRow,
  userId: string,
): Notification {
  const data = parseNotificationDataField(row.data);
  const scope = row.scope_type ?? data.scope_type;
  if (typeof scope === "string" && scope.length > 0) {
    data.scope_type = scope;
  }
  const eventType =
    typeof row.event_type === "string" ? row.event_type.trim() : "";
  const type =
    typeof data.type === "string" && data.type.length > 0
      ? data.type
      : eventType.length > 0
        ? eventType
        : "general";
  return {
    id: String(row.id),
    user_id: userId,
    type,
    title: row.title,
    message: row.body,
    read: apiHistoryRowIsRead(row),
    created_at: row.sent_at || "",
    meta: data,
  };
}

/** Resolve `inbox` query param for POST mark-read from notification meta. */
export function resolveMarkInboxForNotification(
  n: Notification | undefined,
  defaultInbox: NotificationInboxScope | undefined,
): NotificationInboxScope | undefined {
  const st = n?.meta?.scope_type;
  if (st === "professional_personal") return "professional_personal";
  if (st === "personal_health") return "personal_health";
  return defaultInbox;
}

/** Merge tenant + professional_personal (etc.) API rows by id, newest first. */
export function mergeNotificationHistoryById(
  main: ApiNotificationRow[],
  secondary: ApiNotificationRow[],
): ApiNotificationRow[] {
  const byId = new Map<string, ApiNotificationRow>();
  const upsert = (r: ApiNotificationRow) => {
    const id = String(r.id);
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, r);
      return;
    }
    const tp = new Date(prev.sent_at || 0).getTime();
    const tn = new Date(r.sent_at || 0).getTime();
    if (tn >= tp) byId.set(id, r);
  };
  for (const r of main) upsert(r);
  for (const r of secondary) upsert(r);
  return [...byId.values()].sort((a, b) => {
    const da = new Date(a.sent_at || 0).getTime();
    const db = new Date(b.sent_at || 0).getTime();
    return db - da;
  });
}
