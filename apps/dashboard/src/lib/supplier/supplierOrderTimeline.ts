/**
 * Supplier portal order timeline — wholesaler fulfilment lifecycle.
 */

import type { TimelineStep } from "@/components/prescriptions/StatusTimeline";
import type { ApiSanitizedSupplierOrderDetail } from "@/services/supplierApi";

function formatTs(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function stepState(
  done: boolean,
  current: boolean,
  failed = false,
): TimelineStep["state"] {
  if (failed) return "failed";
  if (current) return "current";
  if (done) return "done";
  return "pending";
}

export function buildSupplierPortalOrderTimeline(
  order: ApiSanitizedSupplierOrderDetail,
): TimelineStep[] {
  const cancelled = order.status === "cancelled";
  const submittedDone = Boolean(order.submittedAt) || order.status !== "cancelled";
  const acknowledgedDone = Boolean(order.acknowledgedAt) ||
    ["acknowledged", "shipped", "partially_received", "received"].includes(
      order.status,
    );
  const shippedDone = Boolean(order.shippedAt) ||
    ["shipped", "partially_received", "received"].includes(order.status);
  const pharmacyReceivedDone = order.status === "received" ||
    order.status === "partially_received" ||
    Boolean(order.receivedAt);

  return [
    {
      id: "submitted",
      label: "Submitted",
      state: stepState(
        submittedDone && !cancelled,
        order.status === "submitted",
        cancelled && !acknowledgedDone,
      ),
      timestamp: formatTs(order.submittedAt),
      description: "Purchase order sent by pharmacy",
    },
    {
      id: "acknowledged",
      label: "Acknowledged",
      state: stepState(
        acknowledgedDone && !cancelled,
        order.status === "acknowledged",
        cancelled && acknowledgedDone && !shippedDone,
      ),
      timestamp: formatTs(order.acknowledgedAt),
      description: "Supplier confirmed the order",
    },
    {
      id: "shipped",
      label: "Shipped",
      state: stepState(
        shippedDone && !cancelled,
        order.status === "shipped",
        false,
      ),
      timestamp: formatTs(order.shippedAt),
      description: order.shipmentCarrier || order.shipmentTrackingNumber
        ? [
          order.shipmentCarrier,
          order.shipmentTrackingNumber
            ? `Tracking ${order.shipmentTrackingNumber}`
            : null,
        ].filter(Boolean).join(" · ")
        : "Goods dispatched to pharmacy",
    },
    {
      id: "cancelled",
      label: "Cancelled",
      state: cancelled ? "failed" : "pending",
      timestamp: cancelled ? formatTs(order.updatedAt) : undefined,
      description: cancelled
        ? "Order cancelled before pharmacy receipt completed"
        : undefined,
    },
    {
      id: "pharmacy_received",
      label: "Received by pharmacy",
      state: stepState(
        pharmacyReceivedDone,
        order.status === "partially_received",
        false,
      ),
      timestamp: formatTs(order.receivedAt),
      description: pharmacyReceivedDone
        ? order.status === "partially_received"
          ? "Some line quantities booked into pharmacy stock"
          : "All lines received into pharmacy stock"
        : "Awaiting pharmacy goods receipt",
    },
  ].filter((step) => step.id !== "cancelled" || cancelled);
}
