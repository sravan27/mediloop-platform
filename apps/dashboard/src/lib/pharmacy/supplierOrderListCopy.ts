import type { SupplierOrderStatus } from "@/services/pharmacySupplierApi";

export const SUPPLIER_ORDER_STATUS_FILTERS: Array<{
  value: SupplierOrderStatus | "all";
  label: string;
}> = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Submitted" },
  { value: "partially_received", label: "Partially received" },
  { value: "received", label: "Received" },
  { value: "cancelled", label: "Cancelled" },
];

export function supplierOrderListEmptyCopy(
  status: SupplierOrderStatus | "all",
): { title: string; description: string } {
  switch (status) {
    case "draft":
      return {
        title: "No draft supplier orders",
        description:
          "Draft orders list what you intend to order. Your pharmacy owner can create a new draft from reorder proposals or this page.",
      };
    case "submitted":
      return {
        title: "No submitted orders",
        description:
          "Submitted orders are awaiting delivery from your supplier. Nothing is in stock until you mark a delivery received.",
      };
    case "partially_received":
      return {
        title: "No partially received orders",
        description:
          "Orders appear here when some line quantities were booked into stock but others are still outstanding.",
      };
    case "received":
      return {
        title: "No fully received orders",
        description:
          "Fully received orders have all line quantities booked into pharmacy stock.",
      };
    case "cancelled":
      return {
        title: "No cancelled supplier orders",
        description: "Cancelled orders are kept for audit but no longer accept receipts.",
      };
    default:
      return {
        title: "No supplier orders yet",
        description:
          "Track wholesaler restocks from draft through submission and receipt into inventory.",
      };
  }
}
