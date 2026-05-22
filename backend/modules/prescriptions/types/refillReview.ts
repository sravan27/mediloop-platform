/**
 * Doctor refill review workspace — read models and queue filters.
 */

import type { RefillSchedulingHint } from "../scheduling/refillSchedulingTypes.ts";
import type {
  RecurringPlanReminderVisibility,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "./recurring.ts";
import type { RefillRequestReviewStatus } from "./statuses.ts";
import type { Prescription, PrescriptionItem } from "./prescription.ts";

export type RefillReviewUrgency = "overdue" | "due_soon" | "routine";

export type RefillReviewTriggeredByFilter = "patient" | "system" | "pharmacist";

export type RefillReviewStatusFilter = RefillRequestReviewStatus;

export interface RefillReviewQueueFilters {
  status?: RefillRequest["status"];
  urgency?: RefillReviewUrgency;
  /** Scheduling + persisted manual_review_required. */
  manualReviewOnly?: boolean;
  /** Persisted follow_up_requested only. */
  followUpOnly?: boolean;
  /** Persisted pending_review (excludes follow-up / manual flags). */
  pendingReviewOnly?: boolean;
  reviewStatus?: RefillReviewStatusFilter;
  triggeredBy?: RefillReviewTriggeredByFilter;
  limit?: number;
}

export interface RefillReviewAdherenceSummary {
  adherenceScore: number | null;
  adherenceRiskLevel: string | null;
  severeRiskTriggered: boolean;
  componentsPresent: string[];
  snapshotAt: string | null;
}

export interface RefillReviewQueueFlags {
  manualReviewRequired: boolean;
  lowConfidence: boolean;
  overdue: boolean;
  dueSoon: boolean;
  duplicateProtectionActive: boolean;
  followUpRequested: boolean;
  persistedManualReview: boolean;
}

export interface RefillReviewQueueItem {
  request: RefillRequest;
  plan: RecurringPrescriptionPlan;
  medicationName: string;
  schedulingHint: RefillSchedulingHint;
  reminderVisibility: RecurringPlanReminderVisibility;
  urgency: RefillReviewUrgency;
  flags: RefillReviewQueueFlags;
}

export interface RefillReviewClinicalHolds {
  followUpRequested: boolean;
  manualReviewFlagged: boolean;
  reviewStatus: RefillRequestReviewStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  reviewedByUserId: string | null;
  followUpRequestedAt: string | null;
  manualReviewRequiredAt: string | null;
}

export interface RefillReviewContext {
  request: RefillRequest;
  plan: RecurringPrescriptionPlan;
  prescription: Pick<
    Prescription,
    | "id"
    | "patientId"
    | "animalId"
    | "prescriberType"
    | "signedAt"
    | "professionalTenantId"
  >;
  item: PrescriptionItem;
  schedulingHint: RefillSchedulingHint;
  reminderVisibility: RecurringPlanReminderVisibility;
  urgency: RefillReviewUrgency;
  flags: RefillReviewQueueFlags;
  adherence: RefillReviewAdherenceSummary | null;
  planRefillHistory: RefillRequest[];
  clinicalHolds: RefillReviewClinicalHolds;
}

export interface RefillClinicalHoldBody {
  note?: string | null;
}

/** Patient-safe refill request slice (no internal review_note). */
export interface PatientVisibleRefillRequest {
  id: string;
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  triggeredBy: RefillRequest["triggeredBy"];
  status: RefillRequest["status"];
  reviewStatus: RefillRequestReviewStatus;
  pharmacyTenantId: string | null;
  resultingOrderId: string | null;
  doctorDecisionAt: string | null;
  createdAt: string;
  updatedAt: string;
}
