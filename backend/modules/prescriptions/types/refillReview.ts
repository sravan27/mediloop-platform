/**
 * Doctor refill review workspace — read models and queue filters.
 */

import type { RefillSchedulingHint } from "../scheduling/refillSchedulingTypes.ts";
import type {
  RecurringPlanReminderVisibility,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "./recurring.ts";
import type { Prescription, PrescriptionItem } from "./prescription.ts";

export type RefillReviewUrgency = "overdue" | "due_soon" | "routine";

export type RefillReviewTriggeredByFilter = "patient" | "system" | "pharmacist";

export interface RefillReviewQueueFilters {
  status?: RefillRequest["status"];
  urgency?: RefillReviewUrgency;
  manualReviewOnly?: boolean;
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
  clinicalHolds: {
    followUpRequested: boolean;
    manualReviewFlagged: boolean;
  };
}

export interface RefillClinicalHoldBody {
  note?: string | null;
}
