/**
 * Sanitized supplier-facing supplier order DTOs (no PHI / Rx / payment).
 */

import type { SupplierOrderStatus } from "../../prescriptions/types/statuses.ts";

export interface SanitizedSupplierOrderLine {
  orderItemId: string;
  medicationName: string;
  medicationCode: string;
  medicationCodeSystem: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityRemaining: number;
}

export interface SanitizedSupplierOrderListItem {
  supplierOrderId: string;
  status: SupplierOrderStatus;
  pharmacyDisplayName: string;
  buyerAccountCode: string | null;
  lineCount: number;
  submittedAt: string | null;
  acknowledgedAt: string | null;
  shippedAt: string | null;
  shipmentCarrier: string | null;
  shipmentTrackingNumber: string | null;
  receivedAt: string | null;
  expectedDeliveryDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SanitizedSupplierOrderDetail {
  supplierOrderId: string;
  status: SupplierOrderStatus;
  pharmacyDisplayName: string;
  buyerAccountCode: string | null;
  submittedAt: string | null;
  acknowledgedAt: string | null;
  shippedAt: string | null;
  shipmentCarrier: string | null;
  shipmentTrackingNumber: string | null;
  receivedAt: string | null;
  expectedDeliveryDate: string | null;
  createdAt: string;
  updatedAt: string;
  lineItems: SanitizedSupplierOrderLine[];
}

/** Keys that must never appear on supplier API responses. */
export const SUPPLIER_ORDER_FORBIDDEN_RESPONSE_KEYS = [
  "patientId",
  "patient_id",
  "prescriptionId",
  "prescription_id",
  "diagnosis",
  "adherence",
  "prescriptionQr",
  "prescription_qr",
  "deliveryQr",
  "delivery_qr",
  "paymentSession",
  "payment_session",
  "notes",
  "pharmacyTenantId",
  "pharmacy_tenant_id",
  "createdByUserId",
  "created_by_user_id",
] as const;
