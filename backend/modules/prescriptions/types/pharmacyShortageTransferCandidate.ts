export type PharmacyShortageTransferMatchType =
  | "all_items_available"
  | "partial_items_available"
  | "unknown_stock";

export type PharmacyShortageTransferCandidateStatus =
  | "suggested"
  | "selected_by_patient"
  | "expired";

export interface PharmacyShortageTransferCandidate {
  id: string;
  shortageNotificationId: string;
  patientUserId: string;
  candidatePharmacyTenantId: string;
  matchType: PharmacyShortageTransferMatchType;
  status: PharmacyShortageTransferCandidateStatus;
  distanceKm: number | null;
  createdAt: string;
  selectedAt: string | null;
}
