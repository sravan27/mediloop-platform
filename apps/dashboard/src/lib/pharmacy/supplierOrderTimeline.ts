/**
 * Supplier order operational timeline — pure builders for detail UX.
 */

import type { TimelineStep } from "@/components/prescriptions/StatusTimeline";
import type {
  ApiSupplierOrder,
  ApiSupplierOrderItem,
  ApiSupplierOrderStockReceipt,
} from "@/services/pharmacySupplierApi";

export interface LineReceiveSummary {
  id: string;
  medicationName: string;
  medicationCode: string;
  medicationCodeSystem: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityRemaining: number;
  receiveState: "pending" | "partial" | "complete";
  supplierSku: string | null;
  packSize: number | null;
  regulatoryType: string | null;
  unitCost: number | null;
  currency: string | null;
}

export function formatStaffUserId(userId: string | null | undefined): string {
  if (!userId) return "—";
  return `Staff · ${userId.slice(0, 8)}…`;
}

export function summarizeLineItems(items: ApiSupplierOrderItem[]): LineReceiveSummary[] {
  return items.map((line) => {
    const quantityRemaining = Math.max(
      0,
      line.quantityOrdered - line.quantityReceived,
    );
    let receiveState: LineReceiveSummary["receiveState"] = "pending";
    if (line.quantityReceived >= line.quantityOrdered) {
      receiveState = "complete";
    } else if (line.quantityReceived > 0) {
      receiveState = "partial";
    }
    return {
      id: line.id,
      medicationName: line.medicationName,
      medicationCode: line.medicationCode,
      medicationCodeSystem: line.medicationCodeSystem,
      quantityOrdered: line.quantityOrdered,
      quantityReceived: line.quantityReceived,
      quantityRemaining,
      receiveState,
      supplierSku: line.supplierSku,
      packSize: line.packSize,
      regulatoryType: line.regulatoryType,
      unitCost: line.unitCost,
      currency: line.currency,
    };
  });
}

export function orderPendingQuantity(items: ApiSupplierOrderItem[]): number {
  return items.reduce(
    (sum, line) => sum + Math.max(0, line.quantityOrdered - line.quantityReceived),
    0,
  );
}

export function buildSupplierOrderTimeline(
  order: ApiSupplierOrder,
  items: ApiSupplierOrderItem[],
): TimelineStep[] {
  const pendingQty = orderPendingQuantity(items);
  const hasPartialReceive = items.some(
    (l) => l.quantityReceived > 0 && l.quantityReceived < l.quantityOrdered,
  );

  const submittedDone = Boolean(order.submittedAt) ||
    order.status !== "draft";
  const receivedDone = order.status === "received";
  const partialDone = order.status === "partially_received" || hasPartialReceive;

  const draftState = order.status === "draft" ? "current" : "done";
  const submittedState = !submittedDone
    ? "pending"
    : order.status === "submitted" && pendingQty > 0
    ? "current"
    : "done";
  const partialState = receivedDone
    ? "done"
    : !partialDone
    ? "pending"
    : order.status === "partially_received"
    ? "current"
    : "done";
  const receivedState = receivedDone
    ? "done"
    : submittedDone && pendingQty === 0 && partialDone
    ? "done"
    : order.status === "submitted" || order.status === "partially_received"
    ? "pending"
    : "pending";

  return [
    {
      id: "draft_created",
      label: "Draft created",
      state: draftState,
      timestamp: formatTs(order.createdAt),
      description: "Order lines defined for wholesaler restock",
    },
    {
      id: "submitted",
      label: "Submitted to supplier",
      state: submittedState,
      timestamp: formatTs(order.submittedAt),
      description: submittedDone
        ? "Sent for fulfilment — stock not updated yet"
        : "Waiting for pharmacy owner to submit",
    },
    {
      id: "partially_received",
      label: "Partially received",
      state: partialState,
      timestamp: partialDone && !receivedDone
        ? formatTs(order.updatedAt)
        : undefined,
      description: partialDone
        ? `${pendingQty} unit(s) still pending across lines`
        : "No goods booked into stock yet",
    },
    {
      id: "received",
      label: "Fully received",
      state: receivedState,
      timestamp: formatTs(order.receivedAt),
      description: receivedDone
        ? "All lines received into pharmacy stock"
        : pendingQty > 0
        ? `${pendingQty} unit(s) still outstanding`
        : "Awaiting delivery receipt",
    },
  ];
}

function formatTs(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function mergeStockReceiptViews(
  persisted: ApiSupplierOrderStockReceipt[],
  sessionImpacts: Array<{
    orderItemId: string;
    stockItemId: string;
    medicationCode: string;
    medicationCodeSystem: string;
    quantityReceived: number;
    quantityAvailableBefore: number;
    quantityAvailableAfter: number;
  }> | null,
): Array<{
  key: string;
  label: string;
  detail: string;
  receivedAt?: string;
}> {
  const rows: Array<{
    key: string;
    label: string;
    detail: string;
    receivedAt?: string;
  }> = [];

  for (const receipt of persisted) {
    rows.push({
      key: receipt.movementId,
      label: `${receipt.medicationCodeSystem} · ${receipt.medicationCode}`,
      detail: `+${receipt.quantityReceived} units booked to stock`,
      receivedAt: receipt.receivedAt,
    });
  }

  if (sessionImpacts) {
    for (const impact of sessionImpacts) {
      const already = persisted.some((r) =>
        r.stockItemId === impact.stockItemId &&
        r.quantityReceived === impact.quantityReceived
      );
      if (already) continue;
      rows.push({
        key: `session-${impact.orderItemId}`,
        label: `${impact.medicationCodeSystem} · ${impact.medicationCode}`,
        detail: `+${impact.quantityReceived} units (${impact.quantityAvailableBefore} → ${impact.quantityAvailableAfter} available)`,
      });
    }
  }

  return rows;
}
