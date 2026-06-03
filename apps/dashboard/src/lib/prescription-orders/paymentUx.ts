import type {
  OrderPaymentInfo,
  PaymentSessionSummary,
  PharmacyOrderStatus,
} from "@/services/prescriptionOrdersApi";
import { resolveDisplayStatus, sessionIsExpired } from "./orderStatusCopy";

export interface PaymentUxState {
  showPayCta: boolean;
  showRenewCta: boolean;
  showAwaitingPreparation: boolean;
  payLabel: string;
  renewLabel: string;
  helperText: string | null;
}

const PAID_OR_LATER: PharmacyOrderStatus[] = [
  "paid",
  "preparing",
  "packaged",
  "ready_for_pickup",
  "out_for_delivery",
  "delivered",
  "partially_delivered",
];

export function derivePaymentUx(
  info: OrderPaymentInfo | null,
): PaymentUxState {
  if (!info) {
    return {
      showPayCta: false,
      showRenewCta: false,
      showAwaitingPreparation: true,
      payLabel: "",
      renewLabel: "",
      helperText: "Loading payment details…",
    };
  }

  const { order, paymentSession } = info;
  const display = resolveDisplayStatus(
    order.status,
    paymentSession?.status,
    paymentSession?.expiresAt,
  );

  if (PAID_OR_LATER.includes(order.status)) {
    return {
      showPayCta: false,
      showRenewCta: false,
      showAwaitingPreparation: false,
      payLabel: "",
      renewLabel: "",
      helperText: "Payment received. Your pharmacy will continue fulfilment.",
    };
  }

  if (
    order.status === "draft" ||
    order.status === "awaiting_patient_confirmation"
  ) {
    return {
      showPayCta: false,
      showRenewCta: false,
      showAwaitingPreparation: true,
      payLabel: "",
      renewLabel: "",
      helperText:
        "Your pharmacy is preparing this prescription. You will be notified when payment is requested.",
    };
  }

  if (order.status !== "awaiting_payment") {
    return {
      showPayCta: false,
      showRenewCta: false,
      showAwaitingPreparation: false,
      payLabel: "",
      renewLabel: "",
      helperText: null,
    };
  }

  const session = paymentSession;
  const hasLiveSession = session != null &&
    session.status === "pending" &&
    !sessionIsExpired(session.expiresAt);
  const needsRenew = display === "payment_expired" ||
    display === "payment_failed" ||
    !hasLiveSession;

  return {
    showPayCta: hasLiveSession,
    showRenewCta: needsRenew,
    showAwaitingPreparation: false,
    payLabel: "Continue to secure payment",
    renewLabel: "Request a new payment link",
    helperText: needsRenew && !hasLiveSession
      ? "Your previous payment link has expired. Request a new link from your pharmacy."
      : "You will be redirected to our secure payment partner. Mediloop does not store card details.",
  };
}

export function openCheckoutSession(session: PaymentSessionSummary): void {
  if (!session.checkoutUrl?.startsWith("http")) {
    throw new Error("Invalid checkout URL");
  }
  window.location.assign(session.checkoutUrl);
}
