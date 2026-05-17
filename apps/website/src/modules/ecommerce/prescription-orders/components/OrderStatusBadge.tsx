import { Badge } from "@/components/ui/badge";
import {
  displayStatusLabel,
  resolveDisplayStatus,
  type PatientOrderDisplayStatus,
} from "../lib/orderStatusCopy.ts";
import type { PharmacyOrderStatus } from "../api/prescriptionOrdersApi.ts";

const VARIANT: Record<
  PatientOrderDisplayStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  awaiting_pharmacy_preparation: "secondary",
  awaiting_payment: "default",
  payment_failed: "destructive",
  payment_expired: "destructive",
  paid: "default",
  packaged: "secondary",
  in_transit: "default",
  delivered: "secondary",
  partially_fulfilled: "outline",
  cancelled: "destructive",
};

export function OrderStatusBadge({
  status,
  className,
}: {
  status: PharmacyOrderStatus;
  className?: string;
}) {
  const display = resolveDisplayStatus(status);
  return (
    <Badge variant={VARIANT[display]} className={className}>
      {displayStatusLabel(display)}
    </Badge>
  );
}
