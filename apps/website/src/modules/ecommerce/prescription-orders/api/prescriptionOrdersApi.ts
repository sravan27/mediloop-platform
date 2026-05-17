import {
  mediloopFetchJson,
  MediloopApiError,
} from "../../lib/mediloopApi.ts";

export { MediloopApiError };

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

export interface ApiOrderStatus {
  id: string;
  pharmacyTenantId: string;
  patientId: string;
  status: PharmacyOrderStatus;
  partialOrderReason: string | null;
  createdAt: string;
  updatedAt: string;
  assembledAt: string | null;
  lockedForPaymentAt: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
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

export async function listPatientPrescriptionOrders(): Promise<
  PatientOrderListItem[]
> {
  const body = await mediloopFetchJson<{ orders: PatientOrderListItem[] }>(
    "/api/prescriptions/orders",
    { method: "GET" },
  );
  return body.orders;
}

export async function getPrescriptionOrderStatus(
  orderId: string,
): Promise<ApiOrderStatus> {
  const body = await mediloopFetchJson<{ order: ApiOrderStatus }>(
    `/api/orders/${encodeURIComponent(orderId)}/status`,
    { method: "GET" },
  );
  return body.order;
}

export async function getPrescriptionOrderPaymentInfo(
  orderId: string,
): Promise<OrderPaymentInfo> {
  return await mediloopFetchJson<OrderPaymentInfo>(
    `/api/prescriptions/orders/${encodeURIComponent(orderId)}/payment-info`,
    { method: "GET" },
  );
}

export async function requestPrescriptionOrderPayment(
  orderId: string,
  opts?: { force?: boolean },
): Promise<PaymentSessionSummary> {
  return await mediloopFetchJson<PaymentSessionSummary>(
    `/api/prescriptions/orders/${encodeURIComponent(orderId)}/request-payment`,
    {
      method: "POST",
      body: JSON.stringify(opts ?? {}),
    },
  );
}
