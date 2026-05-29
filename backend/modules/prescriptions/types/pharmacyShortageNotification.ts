export type PharmacyShortageNotificationStatus =
  | "draft"
  | "sent"
  | "acknowledged"
  | "cancelled";

export type PharmacyShortageReason =
  | "out_of_stock"
  | "partial_stock"
  | "under_order"
  | "discontinued"
  | "unavailable"
  | "generic_available";

export type PatientShortageChoice =
  | "wait_for_restock"
  | "accept_generic"
  | "request_other_pharmacy"
  | "cancel_item";

export interface PharmacyShortageNotification {
  id: string;
  pharmacyTenantId: string;
  prescriptionId: string;
  pharmacyOrderId: string | null;
  pharmacyOrderItemId: string | null;
  prescriptionItemId: string;
  patientUserId: string;
  status: PharmacyShortageNotificationStatus;
  reason: PharmacyShortageReason;
  pharmacistMessage: string | null;
  expectedRestockDate: string | null;
  patientChoiceRequested: boolean;
  patientChoice: PatientShortageChoice | null;
  sentAt: string | null;
  acknowledgedAt: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

/** Patient-safe view with medication display from their prescription line. */
export interface PatientShortageNotificationView extends PharmacyShortageNotification {
  medicationName: string;
  medicationCode: string;
  medicationCodeSystem: string;
}

export interface CreateShortageNotificationInput {
  prescriptionItemId: string;
  reason: PharmacyShortageReason;
  pharmacistMessage?: string | null;
  expectedRestockDate?: string | null;
  patientChoiceRequested?: boolean;
  pharmacyOrderId?: string | null;
  pharmacyOrderItemId?: string | null;
}

export interface RespondShortageNotificationInput {
  patientChoice: PatientShortageChoice;
}
