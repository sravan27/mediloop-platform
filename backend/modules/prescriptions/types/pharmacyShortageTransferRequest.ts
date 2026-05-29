import type { PharmacyShortageTransferMatchType } from "./pharmacyShortageTransferCandidate.ts";
import type { PharmacyShortageReason } from "./pharmacyShortageNotification.ts";

export type PharmacyShortageTransferRequestStatus =
  | "pending_patient_confirmation"
  | "confirmed_by_patient"
  | "sent_to_target_pharmacy"
  | "accepted_by_target_pharmacy"
  | "rejected_by_target_pharmacy"
  | "cancelled"
  | "expired";

export type PharmacyShortageTransferScope = "remaining_items_only";

export interface PharmacyShortageTransferRequestItem {
  id: string;
  transferRequestId: string;
  prescriptionItemId: string;
  requestedQuantity: number | null;
  reason: string | null;
  createdAt: string;
}

export interface PharmacyShortageTransferRequest {
  id: string;
  shortageNotificationId: string;
  prescriptionId: string;
  sourcePharmacyTenantId: string;
  targetPharmacyTenantId: string;
  patientUserId: string;
  targetInboxId: string | null;
  status: PharmacyShortageTransferRequestStatus;
  transferScope: PharmacyShortageTransferScope;
  matchType: PharmacyShortageTransferMatchType | null;
  distanceKm: number | null;
  patientConfirmedAt: string | null;
  sentToTargetAt: string | null;
  targetResponseAt: string | null;
  targetRejectionReason: string | null;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Patient-safe view with pharmacy display names. */
export interface PatientTransferRequestView extends PharmacyShortageTransferRequest {
  targetPharmacyName: string | null;
  sourcePharmacyName: string | null;
  remainingItemCount: number;
}

/** Target pharmacy view — only transferred lines, no source basket internals. */
export interface TargetPharmacyTransferRequestView {
  transferRequest: PharmacyShortageTransferRequest;
  patientDisplayName: string | null;
  transferredItems: TargetPharmacyTransferItemView[];
}

export interface TargetPharmacyTransferItemView {
  prescriptionItemId: string;
  medicationName: string;
  medicationCode: string;
  medicationCodeSystem: string;
  requestedQuantity: number | null;
  reason: PharmacyShortageReason | null;
  estimatedAvailability: string | null;
}

export interface SourcePharmacyTransferRequestView {
  transferRequest: PharmacyShortageTransferRequest;
  remainingItemCount: number;
  targetPharmacyName: string | null;
}
