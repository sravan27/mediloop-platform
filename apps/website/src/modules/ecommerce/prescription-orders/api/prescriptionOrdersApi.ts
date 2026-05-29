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

export type PatientShortageChoice =
  | "wait_for_restock"
  | "accept_generic"
  | "request_other_pharmacy"
  | "cancel_item";

export interface PatientShortageNotificationView {
  id: string;
  prescriptionId: string;
  pharmacyOrderId: string | null;
  prescriptionItemId: string;
  status: "sent" | "acknowledged" | "cancelled" | "draft";
  reason: string;
  pharmacistMessage: string | null;
  expectedRestockDate: string | null;
  patientChoiceRequested: boolean;
  patientChoice: PatientShortageChoice | null;
  medicationName: string;
  medicationCode: string;
  medicationCodeSystem: string;
}

export async function listOrderShortageNotifications(
  orderId: string,
): Promise<PatientShortageNotificationView[]> {
  const body = await mediloopFetchJson<{ items: PatientShortageNotificationView[] }>(
    `/api/patient/prescription-orders/${encodeURIComponent(orderId)}/shortage-notifications`,
    { method: "GET" },
  );
  return body.items;
}

export async function respondToShortageNotification(
  notificationId: string,
  patientChoice: PatientShortageChoice,
): Promise<PatientShortageNotificationView> {
  const body = await mediloopFetchJson<{ notification: PatientShortageNotificationView }>(
    `/api/patient/shortage-notifications/${encodeURIComponent(notificationId)}/respond`,
    {
      method: "POST",
      body: JSON.stringify({ patientChoice }),
    },
  );
  return body.notification;
}
