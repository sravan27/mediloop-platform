import { Badge } from "@/components/ui/badge";
import type { PharmacyStockAvailabilityStatus } from "@/services/pharmacyInventoryApi";

const LABELS: Record<PharmacyStockAvailabilityStatus, string> = {
  in_stock: "In stock",
  low_stock: "Low stock",
  out_of_stock: "Out of stock",
  under_order: "Under order",
  not_stocked_anymore: "Discontinued",
  generic_available: "Generic available",
  requires_special_order: "Special order",
  controlled_stock_requires_validation: "Controlled — validation",
  unknown: "Unknown",
};

const VARIANT: Record<
  PharmacyStockAvailabilityStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  in_stock: "default",
  low_stock: "secondary",
  out_of_stock: "destructive",
  under_order: "outline",
  not_stocked_anymore: "destructive",
  generic_available: "outline",
  requires_special_order: "outline",
  controlled_stock_requires_validation: "secondary",
  unknown: "outline",
};

export function PharmacyStockStatusBadge({
  status,
  isLowStock,
}: {
  status: PharmacyStockAvailabilityStatus;
  isLowStock?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Badge variant={VARIANT[status]}>{LABELS[status]}</Badge>
      {isLowStock && status !== "low_stock" ? (
        <Badge variant="secondary">Below threshold</Badge>
      ) : null}
    </div>
  );
}

