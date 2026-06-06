import type { MarketplaceOrderListItem } from "@/services/marketplaceOrdersApi";
import type { PatientOrderListItem } from "@/services/prescriptionOrdersApi";
import {
  displayStatusLabel,
  resolveDisplayStatus,
} from "@/lib/prescription-orders/orderStatusCopy";

export type TransactionSource = "health" | "marketplace";

export type WalletTransaction = {
  id: string;
  source: TransactionSource;
  title: string;
  description: string;
  statusLabel: string;
  amount: number;
  currencyCode: string;
  date: string;
  kind: "expense" | "pending";
  orderRef: string;
  href?: string;
};

const PHARMACY_PAID_STATUSES = new Set([
  "paid",
  "preparing",
  "packaged",
  "ready_for_pickup",
  "out_for_delivery",
  "delivered",
  "partially_delivered",
]);

const MARKETPLACE_BASE =
  import.meta.env.VITE_MARKETPLACE_URL?.replace(/\/$/, "") ||
  "http://localhost:3004";

function shortRef(id: string): string {
  return `#${id.slice(0, 8).toUpperCase()}`;
}

function marketplaceStatusLabel(order: MarketplaceOrderListItem): string {
  if (order.paymentStatus === "paid" || order.status === "paid") {
    return "Paid";
  }
  if (order.paymentStatus === "failed" || order.status === "failed") {
    return "Payment failed";
  }
  if (order.status === "cancelled") return "Cancelled";
  if (
    order.status === "awaiting_payment" ||
    order.paymentStatus === "pending" ||
    order.paymentStatus === "processing"
  ) {
    return "Awaiting payment";
  }
  return order.status.replace(/_/g, " ");
}

export function pharmacyOrderToTransaction(
  order: PatientOrderListItem,
): WalletTransaction | null {
  const amount = order.patientDueAmount;
  if (amount == null || amount <= 0) return null;

  const isPaid = Boolean(order.paidAt) || PHARMACY_PAID_STATUSES.has(order.status);
  const isPending = order.status === "awaiting_payment";

  if (!isPaid && !isPending) return null;

  const displayStatus = resolveDisplayStatus(order.status);

  return {
    id: `health:${order.id}`,
    source: "health",
    title: "Pharmacy co-pay",
    description: order.pharmacyDisplayName ?? "Prescription order",
    statusLabel: isPending
      ? displayStatusLabel("awaiting_payment")
      : displayStatusLabel(displayStatus === "awaiting_payment" ? "paid" : displayStatus),
    amount,
    currencyCode: order.currencyCode,
    date: order.paidAt ?? order.createdAt,
    kind: isPending ? "pending" : "expense",
    orderRef: shortRef(order.id),
    href: `/orders/${order.id}/status`,
  };
}

export function marketplaceOrderToTransaction(
  order: MarketplaceOrderListItem,
): WalletTransaction | null {
  const amountCents = order.totalAmount ?? order.subtotalAmount;
  if (amountCents == null || amountCents <= 0) return null;

  const amount = amountCents / 100;
  const isPaid =
    order.paymentStatus === "paid" || order.status === "paid";
  const isPending =
    !isPaid &&
    (order.status === "awaiting_payment" ||
      order.paymentStatus === "pending" ||
      order.paymentStatus === "processing");

  if (!isPaid && !isPending) return null;

  const itemLabel =
    order.itemCount === 1 ? "1 item" : `${order.itemCount} items`;

  return {
    id: `marketplace:${order.id}`,
    source: "marketplace",
    title: "Marketplace purchase",
    description: itemLabel,
    statusLabel: marketplaceStatusLabel(order),
    amount,
    currencyCode: order.currency || "EUR",
    date: order.updatedAt ?? order.createdAt,
    kind: isPending ? "pending" : "expense",
    orderRef: shortRef(order.id),
    href: `${MARKETPLACE_BASE}/account/orders/${encodeURIComponent(order.id)}`,
  };
}

export function mergeWalletTransactions(
  pharmacyOrders: PatientOrderListItem[],
  marketplaceOrders: MarketplaceOrderListItem[],
): WalletTransaction[] {
  const rows = [
    ...pharmacyOrders.map(pharmacyOrderToTransaction),
    ...marketplaceOrders.map(marketplaceOrderToTransaction),
  ].filter((t): t is WalletTransaction => t != null);

  return rows.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
}

export function sourceLabel(source: TransactionSource): string {
  return source === "health" ? "Health platform" : "Marketplace";
}
