import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  prescriptionIdFromNotificationMeta,
  inboxIdFromNotificationMeta,
  prescriptionDocumentIdFromNotificationMeta,
  isPrescriptionLifecycleNotification,
  isPrescriptionDocumentNotification,
} from "@/lib/notifications/notificationInbox";

interface PrescriptionNotificationActionsProps {
  notificationType: string;
  meta: Record<string, unknown> | undefined;
  userRole: string | null | undefined;
  isPharmacist: boolean;
  onMarkRead: (id: string) => void | Promise<void>;
  notificationId: string;
  compact?: boolean;
  onRequestCloseSurroundingUi?: () => void;
}

/**
 * Navigate to the prescription detail (patient / prescriber) or pharmacy
 * preparation view from a lifecycle notification.
 */
export function PrescriptionNotificationActions({
  notificationType,
  meta,
  userRole,
  isPharmacist,
  onMarkRead,
  notificationId,
  compact,
  onRequestCloseSurroundingUi,
}: PrescriptionNotificationActionsProps) {
  const navigate = useNavigate();

  if (!isPrescriptionLifecycleNotification(notificationType, meta)) {
    return null;
  }

  const prescriptionId = prescriptionIdFromNotificationMeta(meta);
  const inboxId = inboxIdFromNotificationMeta(meta);
  const documentId = prescriptionDocumentIdFromNotificationMeta(meta);
  const recipient =
    typeof meta?.recipient === "string" ? meta.recipient : "";

  const pharmacistView = userRole === "pharmacist" || isPharmacist ||
    recipient === "pharmacy";
  const patientView = userRole === "patient" || recipient === "patient";
  const isDocumentNotification = isPrescriptionDocumentNotification(
    notificationType,
    meta,
  );

  const canNavigate = pharmacistView
    ? inboxId.length > 0
    : isDocumentNotification
    ? documentId.length > 0
    : prescriptionId.length > 0;

  if (!canNavigate) {
    return null;
  }

  const openPrescription = async () => {
    onRequestCloseSurroundingUi?.();
    try {
      await onMarkRead(notificationId);
    } catch {
      // Navigation still helps even if mark-read fails.
    }

    if (pharmacistView && inboxId.length > 0) {
      navigate(`/pharmacy/prescriptions/${inboxId}/preparation`, {
        state: { preserveAuth: true, keepSidebar: true },
      });
      return;
    }

    if (patientView && documentId.length > 0) {
      navigate(
        `/dashboard?view=uploaded-prescriptions&documentId=${
          encodeURIComponent(documentId)
        }`,
        { state: { preserveAuth: true, keepSidebar: true } },
      );
      return;
    }

    if (patientView && prescriptionId.length > 0) {
      navigate(`/my-prescriptions/${prescriptionId}`, {
        state: { preserveAuth: true, keepSidebar: true },
      });
      return;
    }

    if (prescriptionId.length > 0) {
      navigate(`/prescriptions/${prescriptionId}`, {
        state: { preserveAuth: true, keepSidebar: true },
      });
    }
  };

  return (
    <div
      className={compact ? "mt-2" : "mt-3"}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="whitespace-nowrap"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void openPrescription()}
      >
        View {isDocumentNotification ? "upload" : "prescription"}
      </Button>
    </div>
  );
}
