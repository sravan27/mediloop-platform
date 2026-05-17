import type { ApiSanitizedSupplierOrderDetail } from "@/services/supplierApi";

export function canAcknowledgeSupplierOrder(
  order: Pick<ApiSanitizedSupplierOrderDetail, "status">,
): boolean {
  return order.status === "submitted";
}

export function canShipSupplierOrder(
  order: Pick<ApiSanitizedSupplierOrderDetail, "status">,
): boolean {
  return order.status === "acknowledged";
}

export function canCancelSupplierOrder(
  order: Pick<ApiSanitizedSupplierOrderDetail, "status" | "lineItems">,
): boolean {
  if (order.status !== "submitted" && order.status !== "acknowledged") {
    return false;
  }
  return !order.lineItems.some((line) => line.quantityReceived > 0);
}
