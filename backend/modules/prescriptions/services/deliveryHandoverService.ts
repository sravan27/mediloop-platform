import type { Delivery } from "../types/delivery.ts";
import type {
  DeliverySlaStatus,
  PharmacyCourierHandoverStatus,
} from "../types/deliveryGovernance.ts";
import { computeSlaStatus } from "./deliverySlaService.ts";

const HANDOVER_WARNING =
  "Courier not authenticated/confirmed. Do not hand over package.";

export function buildHandoverStatus(
  delivery: Delivery,
  courierDisplayName: string | null,
): PharmacyCourierHandoverStatus {
  const assignmentConfirmed = Boolean(delivery.assignmentConfirmedAt);
  const hasCourier = Boolean(delivery.assignedCourierUserId);
  const courierAuthenticated = hasCourier && assignmentConfirmed;
  const sealedReady = delivery.status === "assigned" ||
    delivery.status === "pending_assignment";

  let warningMessage: string | null = null;
  if (sealedReady && hasCourier && !assignmentConfirmed) {
    warningMessage = HANDOVER_WARNING;
  } else if (sealedReady && !hasCourier && delivery.deliveryProviderId) {
    warningMessage =
      "No courier assigned to this delivery. Assign and confirm before handover.";
  }

  const slaStatus = (delivery.slaStatus ??
    computeSlaStatus({
      promisedBy: delivery.promisedBy,
      deliveryStatus: delivery.status,
      deliveredAt: delivery.deliveredAt,
    })) as DeliverySlaStatus | null;

  return {
    canHandOverToCourier: sealedReady && courierAuthenticated,
    warningMessage,
    courierDisplayName,
    assignmentConfirmed,
    courierAuthenticated,
    slaStatus,
  };
}
