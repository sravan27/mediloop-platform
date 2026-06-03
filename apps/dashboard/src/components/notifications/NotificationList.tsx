import React from "react";
import type { Notification } from "@/types/notifications";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Bell, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/auth/useAuth";
import { ConsultationRequestNotificationActions } from "./ConsultationRequestNotificationActions";
import { PrescriptionNotificationActions } from "./PrescriptionNotificationActions";
import { OrderPaymentNotificationActions } from "./OrderPaymentNotificationActions";
import { RescheduleNotificationActions } from "./RescheduleNotificationActions";
import {
  isOrderPaymentNotification,
  isPrescriptionLifecycleNotification,
  teleconsultationIdFromNotificationMeta,
} from "@/lib/notifications/notificationInbox";

interface NotificationListProps {
  notifications: Notification[];
  onMarkRead: (id: string) => void;
  /** When set, clicking a row selects it (caller handles navigation / expand). */
  onOpenNotification?: (notification: Notification) => void;
  /** Highlight a row (e.g. deep-linked from the bell). */
  highlightId?: string | null;
  /** When it matches a row id, full message is shown inline (feed-style). */
  expandedId?: string | null;
  /**
   * `popover` — compact height for the header bell dropdown.
   * `page` — taller list for the full notifications view.
   */
  variant?: "popover" | "page";
  /** Refetch after doctor accepts/declines from an actionable notification. */
  onConsultationActionComplete?: () => void;
  /** Close parent UI (e.g. bell popover) before opening a modal workflow. */
  onRequestCloseSurroundingUi?: () => void;
}

const NotificationList = ({
  notifications,
  onMarkRead,
  onOpenNotification,
  highlightId,
  expandedId,
  variant = "popover",
  onConsultationActionComplete,
  onRequestCloseSurroundingUi,
}: NotificationListProps) => {
  const { userRole, isPharmacist } = useAuth();

  if (notifications.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
        <Bell className="h-10 w-10 mb-2 opacity-20" />
        <p>No notifications to display</p>
      </div>
    );
  }

  const scrollMaxClass =
    variant === "page" ? "max-h-[min(70vh,560px)]" : "max-h-[300px]";

  const listBody = (
    <div className="divide-y">
        {notifications.map((notification) => {
          const isExpanded = expandedId === notification.id;
          const meta = notification.meta;
          const tcId = teleconsultationIdFromNotificationMeta(meta);
          const rescheduleRid =
            typeof meta?.reschedule_request_id === "string"
              ? meta.reschedule_request_id.trim()
              : "";
          const requestedBy =
            typeof meta?.requested_by === "string" ? meta.requested_by : "";
          const showConsultActions =
            !notification.read &&
            userRole === "doctor" &&
            notification.type === "consultation_request_pending" &&
            tcId.length > 0;
          const showRescheduleActions =
            !notification.read &&
            notification.type === "consultation_reschedule_pending" &&
            tcId.length > 0 &&
            rescheduleRid.length > 0 &&
            ((userRole === "doctor" && requestedBy === "patient") ||
              (userRole === "patient" && requestedBy === "doctor"));
          const showPrescriptionView =
            isPrescriptionLifecycleNotification(notification.type, meta);
          const showOrderPayment =
            isOrderPaymentNotification(notification.type, meta);

          const summary = (
            <>
              <h4 className="text-sm font-medium">{notification.title}</h4>
              {!isExpanded ? (
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                  {notification.message}
                </p>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-foreground whitespace-pre-wrap break-words">
                  {notification.message || "No message."}
                </p>
              )}
              <span className="text-[10px] text-muted-foreground mt-1 block">
                {new Date(notification.created_at).toLocaleString()}
              </span>
            </>
          );
          return (
            <div
              key={notification.id}
              id={`notification-row-${notification.id}`}
              className={cn(
                "relative flex items-start gap-3 p-3 transition-colors",
                !notification.read && "border-l-4 border-l-primary bg-primary/5",
                highlightId === notification.id && "ring-2 ring-primary ring-inset",
                isExpanded && "border-l-4 border-l-primary bg-primary/10",
              )}
            >
              <div className="min-w-0 flex-1 flex flex-col">
                {onOpenNotification ? (
                  <button
                    type="button"
                    className="rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onOpenNotification(notification)}
                    aria-expanded={isExpanded}
                  >
                    {summary}
                  </button>
                ) : (
                  <div>{summary}</div>
                )}
                {showConsultActions && (
                  <ConsultationRequestNotificationActions
                    notificationId={notification.id}
                    teleconsultationId={tcId}
                    onMarkRead={onMarkRead}
                    onComplete={() => onConsultationActionComplete?.()}
                    compact={variant === "popover"}
                    onRequestCloseSurroundingUi={onRequestCloseSurroundingUi}
                  />
                )}
                {showRescheduleActions && (
                  <RescheduleNotificationActions
                    notificationId={notification.id}
                    teleconsultationId={tcId}
                    rescheduleRequestId={rescheduleRid}
                    counterProposalRequesterRole={
                      userRole === "patient" ? "patient" : "doctor"
                    }
                    onMarkRead={onMarkRead}
                    onComplete={() => onConsultationActionComplete?.()}
                    compact={variant === "popover"}
                    onRequestCloseSurroundingUi={onRequestCloseSurroundingUi}
                  />
                )}
                {showPrescriptionView && (
                  <PrescriptionNotificationActions
                    notificationId={notification.id}
                    notificationType={notification.type}
                    meta={meta}
                    userRole={userRole}
                    isPharmacist={Boolean(isPharmacist)}
                    onMarkRead={onMarkRead}
                    compact={variant === "popover"}
                    onRequestCloseSurroundingUi={onRequestCloseSurroundingUi}
                  />
                )}
                {showOrderPayment && (
                  <OrderPaymentNotificationActions
                    notificationId={notification.id}
                    meta={meta}
                    userRole={userRole}
                    onMarkRead={onMarkRead}
                    compact={variant === "popover"}
                    onRequestCloseSurroundingUi={onRequestCloseSurroundingUi}
                  />
                )}
              </div>
              {!notification.read && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMarkRead(notification.id);
                  }}
                  className="ml-auto shrink-0 text-primary hover:text-primary/80"
                  aria-label="Mark as read"
                >
                  <Check className="h-4 w-4" />
                </button>
              )}
            </div>
          );
        })}
    </div>
  );

  /** Bell popover: plain overflow avoids Radix ScrollArea swallowing clicks on action buttons. */
  if (variant === "popover") {
    return (
      <div className={cn(scrollMaxClass, "overflow-y-auto overscroll-contain")}>
        {listBody}
      </div>
    );
  }

  return <ScrollArea className={scrollMaxClass}>{listBody}</ScrollArea>;
};
export default NotificationList;
