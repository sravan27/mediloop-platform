/**
 * Patient prescription order client — list, payment-info, and checkout session.
 *
 * Mirrors `apps/website/.../prescriptionOrdersApi.ts` wire shapes against
 * `backend/modules/prescriptions/types/payments.ts`.
 */

import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export { PrescriptionsApiError as PrescriptionOrdersApiError };

export type PharmacyOrderStatus =
  | "draft"
  | "awaiting_patient_confirmation"
  | "awaiting_payment"
  | "paid"
  | "preparing"
  | "packaged"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "delivered"
  | "partially_delivered"
  | "cancelled";

export type PaymentProviderRecordStatus =
  | "requires_action"
  | "pending"
  | "authorized"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "refunded"
  | "partially_refunded";

export interface PatientOrderListItem {
  id: string;
  prescriptionId: string;
  pharmacyTenantId: string;
  pharmacyDisplayName: string | null;
  status: PharmacyOrderStatus;
  patientDueAmount: number | null;
  currencyCode: string;
  refillRequestId: string | null;
  createdAt: string;
  lockedForPaymentAt: string | null;
  paidAt: string | null;
}

export interface PatientOrderView {
  id: string;
  prescriptionId: string;
  pharmacyTenantId: string;
  status: PharmacyOrderStatus;
  totalAmount: number | null;
  reimbursedAmount: number | null;
  patientDueAmount: number | null;
  currencyCode: string;
  lockedForPaymentAt: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
}

export interface PatientOrderItemView {
  id: string;
  prescriptionItemId: string;
  dispensedMedicationName: string;
  isGenericSubstitution: boolean;
  quantity: number;
  unitPrice: number | null;
  status: string;
  unavailableReason: string | null;
  patientChoice: string | null;
}

export interface PaymentSessionSummary {
  orderId: string;
  paymentRecordId: string;
  provider: string;
  status: PaymentProviderRecordStatus;
  amount: number;
  currencyCode: string;
  checkoutUrl: string;
  expiresAt: string | null;
  createdAt: string;
}

export interface OrderPaymentInfo {
  order: PatientOrderView;
  items: PatientOrderItemView[];
  paymentSession: PaymentSessionSummary | null;
}

async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, {
    ...init,
    headers: buildAuthHeaders(
      init?.method && init.method !== "GET"
        ? {
            "Content-Type": "application/json",
            ...(init?.headers as Record<string, string>),
          }
        : (init?.headers as Record<string, string>),
    ),
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const code = (data.code as string | undefined) ?? "request_failed";
    const message = data.error ?? res.statusText ?? "Request failed.";
    throw new PrescriptionsApiError(res.status, code, message);
  }
  return data as T;
}

/** GET /api/prescriptions/orders — patient list. */
export async function listPatientPrescriptionOrders(): Promise<
  PatientOrderListItem[]
> {
  const body = await fetchJson<{ orders: PatientOrderListItem[] }>(
    `${MEDILOOP_API_BASE}/api/prescriptions/orders`,
    { method: "GET" },
  );
  return body.orders;
}

/** GET /api/prescriptions/orders/:orderId/payment-info — patient only. */
export async function getPrescriptionOrderPaymentInfo(
  orderId: string,
): Promise<OrderPaymentInfo> {
  return await fetchJson<OrderPaymentInfo>(
    `${MEDILOOP_API_BASE}/api/prescriptions/orders/${
      encodeURIComponent(orderId)
    }/payment-info`,
    { method: "GET" },
  );
}

/** POST /api/prescriptions/orders/:orderId/request-payment — renew Stripe session. */
export async function requestPrescriptionOrderPayment(
  orderId: string,
  opts?: { force?: boolean },
): Promise<PaymentSessionSummary> {
  return await fetchJson<PaymentSessionSummary>(
    `${MEDILOOP_API_BASE}/api/prescriptions/orders/${
      encodeURIComponent(orderId)
    }/request-payment`,
    {
      method: "POST",
      body: JSON.stringify(opts ?? {}),
    },
  );
}
