import { Badge } from "@/components/ui/badge";
import type { DeliveryStatus } from "@/services/deliveryApi";

const LABELS: Record<DeliveryStatus, string> = {
  pending_assignment: "Awaiting assignment",
  assigned: "Assigned",
  picked_up: "Picked up",
  in_transit: "In transit",
  delivered: "Delivered",
  failed: "Failed",
  returned_to_pharmacy: "Returned",
};

export function DeliveryStatusBadge({ status }: { status: DeliveryStatus }) {
  const variant =
    status === "delivered"
      ? "default"
      : status === "failed"
        ? "destructive"
        : "secondary";
  return <Badge variant={variant}>{LABELS[status] ?? status}</Badge>;
}
