import type {
  SupplierProductAvailability,
  SupplierProductStatus,
} from "@/services/supplierProductsApi";

const STATUS_TONE: Record<SupplierProductStatus, string> = {
  draft: "bg-slate-100 text-slate-800",
  active: "bg-emerald-100 text-emerald-900",
  suspended: "bg-amber-100 text-amber-900",
  discontinued: "bg-red-100 text-red-900",
};

export function SupplierProductStatusBadge({
  status,
}: {
  status: SupplierProductStatus;
}) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONE[status]}`}
    >
      {status}
    </span>
  );
}

export function SupplierProductAvailabilityBadge({
  availability,
}: {
  availability: SupplierProductAvailability;
}) {
  const tone =
    availability === "available"
      ? "bg-blue-100 text-blue-900"
      : availability === "limited"
      ? "bg-amber-100 text-amber-900"
      : "bg-slate-100 text-slate-700";
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
      {availability.replace(/_/g, " ")}
    </span>
  );
}
