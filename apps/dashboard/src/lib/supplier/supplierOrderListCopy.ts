import type { SupplierPortalOrderStatus } from "@/services/supplierApi";

export const SUPPLIER_PORTAL_STATUS_FILTERS: Array<{
  value: SupplierPortalOrderStatus | "all";
  label: string;
}> = [
  { value: "all", label: "All" },
  { value: "submitted", label: "Submitted" },
  { value: "acknowledged", label: "Acknowledged" },
  { value: "shipped", label: "Shipped" },
  { value: "partially_received", label: "Partially received" },
  { value: "received", label: "Received" },
  { value: "cancelled", label: "Cancelled" },
];

export function supplierPortalListEmptyCopy(
  status: SupplierPortalOrderStatus | "all",
): { title: string; description: string } {
  switch (status) {
    case "submitted":
      return {
        title: "No submitted orders",
        description:
          "Purchase orders appear here once a pharmacy submits them to your wholesaler account.",
      };
    case "acknowledged":
      return {
        title: "No acknowledged orders",
        description: "Orders you have acknowledged and are preparing to ship.",
      };
    case "shipped":
      return {
        title: "No shipped orders",
        description: "Orders dispatched and awaiting pharmacy receipt.",
      };
    case "partially_received":
      return {
        title: "No partially received orders",
        description: "The pharmacy has received some line quantities but not all.",
      };
    case "received":
      return {
        title: "No fully received orders",
        description: "Completed orders where the pharmacy booked all lines into stock.",
      };
    case "cancelled":
      return {
        title: "No cancelled orders",
        description: "Cancelled purchase orders are kept for audit only.",
      };
    default:
      return {
        title: "No inbound purchase orders",
        description:
          "When pharmacies submit orders linked to your supplier workspace, they will appear here.",
      };
  }
}
