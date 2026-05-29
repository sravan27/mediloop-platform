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

export type NearbyPharmacyMatchType =
  | "all_items_available"
  | "partial_items_available"
  | "unknown_stock";

export interface NearbyPharmacyCandidate {
  pharmacyTenantId: string;
  pharmacyName: string;
  distanceKm: number;
  matchType: NearbyPharmacyMatchType;
  availableItemCount: number;
  missingItemCount: number;
  totalItemCount: number;
  estimatedAvailability: "in_stock" | "partial" | "unknown";
  addressSummary: string | null;
  openingStatus: string | null;
  deliveryAvailable: boolean | null;
  selectAction: "select_candidate_intent";
}

export interface NearbyPharmacyStockLookupResult {
  notificationId: string;
  searchRadiusKm: number;
  anchorLat: number;
  anchorLng: number;
  allItemsAvailable: NearbyPharmacyCandidate[];
  partialItemsAvailable: NearbyPharmacyCandidate[];
  selectedCandidatePharmacyTenantId: string | null;
}

export async function findNearbyPharmaciesForShortage(
  notificationId: string,
  opts?: {
    radiusKm?: number;
    includePartial?: boolean;
    anchorLat?: number;
    anchorLng?: number;
  },
): Promise<NearbyPharmacyStockLookupResult> {
  const params = new URLSearchParams();
  if (opts?.radiusKm != null) params.set("radiusKm", String(opts.radiusKm));
  if (opts?.includePartial === false) params.set("includePartial", "false");
  if (opts?.anchorLat != null) params.set("anchorLat", String(opts.anchorLat));
  if (opts?.anchorLng != null) params.set("anchorLng", String(opts.anchorLng));
  const qs = params.toString();
  return await mediloopFetchJson<NearbyPharmacyStockLookupResult>(
    `/api/patient/shortage-notifications/${encodeURIComponent(notificationId)}/nearby-pharmacies${qs ? `?${qs}` : ""}`,
    { method: "GET" },
  );
}

export async function selectNearbyPharmacyCandidate(
  notificationId: string,
  candidatePharmacyTenantId: string,
  opts?: {
    radiusKm?: number;
    includePartial?: boolean;
    anchorLat?: number;
    anchorLng?: number;
  },
): Promise<{ candidatePharmacyTenantId: string }> {
  const params = new URLSearchParams();
  if (opts?.radiusKm != null) params.set("radiusKm", String(opts.radiusKm));
  if (opts?.includePartial === false) params.set("includePartial", "false");
  if (opts?.anchorLat != null) params.set("anchorLat", String(opts.anchorLat));
  if (opts?.anchorLng != null) params.set("anchorLng", String(opts.anchorLng));
  const qs = params.toString();
  return await mediloopFetchJson<{ candidatePharmacyTenantId: string }>(
    `/api/patient/shortage-notifications/${encodeURIComponent(notificationId)}/select-candidate${qs ? `?${qs}` : ""}`,
    {
      method: "POST",
      body: JSON.stringify({ candidatePharmacyTenantId }),
    },
  );
}

export type TransferRequestStatus =
  | "pending_patient_confirmation"
  | "confirmed_by_patient"
  | "sent_to_target_pharmacy"
  | "accepted_by_target_pharmacy"
  | "rejected_by_target_pharmacy"
  | "cancelled"
  | "expired";

export interface PatientTransferRequestView {
  id: string;
  shortageNotificationId: string;
  prescriptionId: string;
  sourcePharmacyTenantId: string;
  targetPharmacyTenantId: string;
  status: TransferRequestStatus;
  matchType: NearbyPharmacyMatchType | null;
  distanceKm: number | null;
  targetPharmacyName: string | null;
  sourcePharmacyName: string | null;
  remainingItemCount: number;
  targetRejectionReason: string | null;
  patientConfirmedAt: string | null;
  sentToTargetAt: string | null;
  targetResponseAt: string | null;
}

export async function getShortageTransferRequest(
  notificationId: string,
): Promise<PatientTransferRequestView | null> {
  const body = await mediloopFetchJson<{
    transferRequest: PatientTransferRequestView | null;
  }>(
    `/api/patient/shortage-notifications/${encodeURIComponent(notificationId)}/transfer-requests`,
    { method: "GET" },
  );
  return body.transferRequest;
}

export async function confirmShortageTransferRequest(
  notificationId: string,
): Promise<PatientTransferRequestView> {
  const body = await mediloopFetchJson<{ transferRequest: PatientTransferRequestView }>(
    `/api/patient/shortage-notifications/${encodeURIComponent(notificationId)}/transfer-requests`,
    { method: "POST", body: JSON.stringify({}) },
  );
  return body.transferRequest;
}
