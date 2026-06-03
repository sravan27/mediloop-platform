import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  checkoutUrlFromNotificationMeta,
  orderIdFromNotificationMeta,
} from "@/lib/notifications/notificationInbox";

interface OrderPaymentNotificationActionsProps {
  notificationId: string;
  meta: Record<string, unknown> | undefined;
  userRole: string | null | undefined;
  onMarkRead: (id: string) => void | Promise<void>;
  compact?: boolean;
  onRequestCloseSurroundingUi?: () => void;
}

/**
 * Patient action for pharmacy order payment notifications (Stripe checkout).
 */
export function OrderPaymentNotificationActions({
  notificationId,
  meta,
  userRole,
  onMarkRead,
  compact,
  onRequestCloseSurroundingUi,
}: OrderPaymentNotificationActionsProps) {
  const navigate = useNavigate();
  const orderId = orderIdFromNotificationMeta(meta);
  const checkoutUrl = checkoutUrlFromNotificationMeta(meta);

  if (userRole !== "patient" && userRole !== null) {
    return null;
  }

  if (!checkoutUrl && !orderId) {
    return null;
  }

  const openPayment = async () => {
    onRequestCloseSurroundingUi?.();
    try {
      await onMarkRead(notificationId);
    } catch {
      // Navigation still helps even if mark-read fails.
    }

    if (orderId) {
      navigate(`/orders/${orderId}/status`, {
        state: { preserveAuth: true, keepSidebar: true },
      });
      return;
    }

    if (checkoutUrl) {
      window.open(checkoutUrl, "_blank", "noopener,noreferrer");
    }
  };

  const openOrderStatus = async () => {
    onRequestCloseSurroundingUi?.();
    try {
      await onMarkRead(notificationId);
    } catch {
      // Navigation still helps even if mark-read fails.
    }
    navigate(`/orders/${orderId}/status`, {
      state: { preserveAuth: true, keepSidebar: true },
    });
  };

  return (
    <div
      className={compact ? "mt-2 flex flex-wrap gap-2" : "mt-3 flex flex-wrap gap-2"}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Button
        type="button"
        size="sm"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void openPayment()}
        data-testid="order-payment-notification-pay"
      >
        Pay now
      </Button>
      {orderId ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void openOrderStatus()}
          data-testid="order-payment-notification-status"
        >
          View order status
        </Button>
      ) : null}
    </div>
  );
}
