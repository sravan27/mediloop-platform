import type {
  ApiOrderStatus,
  PatientOrderListItem,
  PaymentProviderRecordStatus,
  PharmacyOrderStatus,
} from "../api/prescriptionOrdersApi.ts";

/** Patient-facing status bucket for list badges. */
export type PatientOrderDisplayStatus =
  | "awaiting_pharmacy_preparation"
  | "awaiting_payment"
  | "payment_failed"
  | "payment_expired"
  | "paid"
  | "packaged"
  | "in_transit"
  | "delivered"
  | "partially_fulfilled"
  | "cancelled";

export function isRefillOrder(
  order: Pick<PatientOrderListItem, "refillRequestId">,
): boolean {
  return order.refillRequestId != null;
}

export function sessionIsExpired(
  expiresAt: string | null | undefined,
): boolean {
  if (!expiresAt) return false;
  return Date.parse(expiresAt) < Date.now();
}

export function resolveDisplayStatus(
  orderStatus: PharmacyOrderStatus,
  sessionStatus?: PaymentProviderRecordStatus | null,
  sessionExpiresAt?: string | null,
): PatientOrderDisplayStatus {
  if (orderStatus === "cancelled") return "cancelled";
  if (orderStatus === "partially_delivered") return "partially_fulfilled";
  if (orderStatus === "delivered") return "delivered";
  if (orderStatus === "out_for_delivery") return "in_transit";
  if (
    orderStatus === "packaged" ||
    orderStatus === "ready_for_pickup"
  ) {
    return "packaged";
  }
  if (
    orderStatus === "paid" ||
    orderStatus === "preparing"
  ) {
    return "paid";
  }

  if (orderStatus === "awaiting_payment") {
    if (sessionStatus === "failed") return "payment_failed";
    if (
      sessionStatus === "cancelled" ||
      sessionIsExpired(sessionExpiresAt)
    ) {
      return "payment_expired";
    }
    return "awaiting_payment";
  }

  if (
    orderStatus === "draft" ||
    orderStatus === "awaiting_patient_confirmation"
  ) {
    return "awaiting_pharmacy_preparation";
  }

  return "awaiting_pharmacy_preparation";
}

const LABELS: Record<PatientOrderDisplayStatus, string> = {
  awaiting_pharmacy_preparation: "Awaiting pharmacy preparation",
  awaiting_payment: "Payment requested by pharmacy",
  payment_failed: "Payment could not be completed",
  payment_expired: "Payment link expired",
  paid: "Payment received — awaiting fulfilment",
  packaged: "Prepared by pharmacy",
  in_transit: "Out for delivery",
  delivered: "Delivered",
  partially_fulfilled: "Partially delivered",
  cancelled: "Order cancelled",
};

export function displayStatusLabel(status: PatientOrderDisplayStatus): string {
  return LABELS[status];
}

export function formatMoney(
  amount: number | null | undefined,
  currency: string,
): string {
  if (amount == null) return "—";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "EUR",
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

/** Compliance: phrases that must never appear in patient prescription UX. */
export const FORBIDDEN_PHRASES = [
  "buy prescription",
  "buy your prescription",
  "direct medicine checkout",
  "checkout prescription",
  "purchase medication",
] as const;

export function assertCompliantCopy(text: string): void {
  const lower = text.toLowerCase();
  for (const phrase of FORBIDDEN_PHRASES) {
    if (lower.includes(phrase)) {
      throw new Error(`Non-compliant copy detected: "${phrase}"`);
    }
  }
}

export function orderListCaption(order: PatientOrderListItem): string {
  const pharmacy = order.pharmacyDisplayName ?? "Your pharmacy";
  return `Prescription prepared by ${pharmacy}`;
}

export function detailPageSubtitle(order: ApiOrderStatus): string {
  return order.status === "awaiting_payment"
    ? "Payment requested by your pharmacy"
    : "Prescription order from your pharmacy";
}
