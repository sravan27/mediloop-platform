import type { SupplierPortalOrderStatus } from "@/services/supplierApi";

const TONE: Record<SupplierPortalOrderStatus, string> = {
  submitted: "bg-blue-100 text-blue-900",
  acknowledged: "bg-indigo-100 text-indigo-900",
  shipped: "bg-violet-100 text-violet-900",
  partially_received: "bg-amber-100 text-amber-900",
  received: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-red-100 text-red-900",
};

export function SupplierOrderStatusBadge({
  status,
}: {
  status: SupplierPortalOrderStatus;
}) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${TONE[status]}`}
      data-testid="supplier-order-status-badge"
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}
