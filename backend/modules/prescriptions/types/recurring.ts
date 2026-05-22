/**
 * Phase 2 PR 9 — Recurring prescriptions + refill reminder engine.
 *
 * Service-layer / wire types for the three tables this PR consumes:
 *
 *   - `recurring_prescription_plans` (migration_072) — one plan per
 *     prescription_item, prescriber-driven (PR 9 design Choice A1).
 *   - `refill_requests` (migration_073) — one per cycle, transitions
 *     pending_doctor_approval → approved → sent_to_pharmacy → fulfilled
 *     (or → rejected / cancelled).
 *   - `medication_consumption_estimates` (migration_074) — historical
 *     row per (plan, estimate); latest by `computed_at` is the live
 *     value the reminder sweep reads.
 *
 * Database columns stay snake_case; the repository layer is the
 * camelCase boundary. Numeric columns deserialise to JS numbers
 * (NUMERIC(12, 2) and (12, 4) fit safely in double precision).
 */

import type {
  RecurringPlanCycleType,
  RecurringPlanStatus,
  RefillRequestReviewStatus,
  RefillRequestStatus,
  SecuredRefillMode,
} from "./statuses.ts";

export type {
  RecurringPlanCycleType,
  RecurringPlanStatus,
  RefillRequestReviewStatus,
  RefillRequestStatus,
  SecuredRefillMode,
} from "./statuses.ts";

// ---------------------------------------------------------------------------
// Recurring plan
// ---------------------------------------------------------------------------

export interface RecurringPrescriptionPlan {
  id: string;
  prescriptionId: string;
  prescriptionItemId: string;
  patientId: string;

  cycleType: RecurringPlanCycleType;
  /** Required when cycleType = 'days_supply' or 'custom'. */
  cycleDays: number | null;
  totalAllowedRefills: number;
  refillsUsed: number;

  startDate: string;
  endDate: string | null;
  nextEligibleRefillDate: string | null;

  status: RecurringPlanStatus;
  requiresDoctorApprovalEachTime: boolean;
  securedRefillMode: SecuredRefillMode;
  notes: string | null;

  /** Set by scheduling reminder sweep when a reminder is emitted. */
  lastReminderSentAt: string | null;
  /** Date window (`nextRefillDueDate`) covered by the last sweep reminder. */
  lastReminderDueDate: string | null;

  createdAt: string;
  updatedAt: string;
}

/** Read-model enrichment for prescriber/admin recurring plan UIs. */
export interface RecurringPlanReminderVisibility {
  reminderDueSoon: boolean;
  manualReviewRequired: boolean;
  lastReminderSentAt: string | null;
  nextRefillDueDate: string | null;
  estimatedRunOutDate: string | null;
  schedulingConfidence: string | null;
}

/** `POST /api/prescriptions/:prescriptionId/items/:itemId/recurring-plan`. */
export interface CreateRecurringPlanBody {
  cycleType: RecurringPlanCycleType;
  /** Required for `cycleType in ('days_supply', 'custom')`. */
  cycleDays?: number | null;
  totalAllowedRefills: number;
  /** Default: TRUE. Whether each cycle still requires explicit
   *  prescriber approval. PR 9 enforces approval regardless; this
   *  flag is reserved for a future "trusted long-term refill" PR. */
  requiresDoctorApprovalEachTime?: boolean;
  startDate?: string;
  endDate?: string | null;
  notes?: string | null;
  securedRefillMode?: SecuredRefillMode;
}

/** `PATCH /api/recurring-plans/:id/(pause|resume|end|cancel)`. */
export interface LifecycleTransitionBody {
  reason?: string | null;
}

// ---------------------------------------------------------------------------
// Refill request
// ---------------------------------------------------------------------------

export type RefillTriggeredBy = "patient" | "system" | "pharmacist";

export interface RefillRequest {
  id: string;
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;

  triggeredBy: RefillTriggeredBy;
  status: RefillRequestStatus;

  reviewStatus: RefillRequestReviewStatus;
  reviewNote: string | null;
  reviewedByUserId: string | null;
  reviewedByMembershipId: string | null;
  reviewedAt: string | null;
  followUpRequestedAt: string | null;
  manualReviewRequiredAt: string | null;

  pharmacyTenantId: string | null;
  resultingOrderId: string | null;

  doctorDecisionUserId: string | null;
  doctorDecisionAt: string | null;
  doctorRejectionReason: string | null;
  /** Set when refill approval mints a secured artifact (migration_096). */
  securedArtifactId: string | null;

  createdAt: string;
  updatedAt: string;
}

/** `POST /api/refill-requests` (patient-initiated). */
export interface CreateRefillRequestBody {
  recurringPlanId: string;
  /** Patient may pre-select; defaults to the patient's preferred
   *  pharmacy at approval time if not provided. */
  pharmacyTenantId?: string | null;
}

/** `POST /api/refill-requests/:id/approve`. */
export interface ApproveRefillBody {
  /** Optional override at decision time. Required if neither the
   *  request nor the patient profile carries a default pharmacy. */
  pharmacyTenantId?: string | null;
}

/** `POST /api/refill-requests/:id/reject`. */
export interface RejectRefillBody {
  /** Free-form clinical reason. Stored on the row and surfaced in
   *  the patient notification. */
  reason: string;
}

// ---------------------------------------------------------------------------
// Consumption estimate
// ---------------------------------------------------------------------------

export type ConsumptionEstimateSource =
  | "dosage_formula"
  | "patient_reported"
  | "pharmacy_reported";

export interface MedicationConsumptionEstimate {
  id: string;
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;

  estimatedQuantityRemaining: number;
  estimatedDaysRemaining: number;
  estimatedRunOutDate: string;

  estimateSource: ConsumptionEstimateSource;

  computedAt: string;
  createdAt: string;
}

/** Pure-function output of the depletion math. Not persisted itself
 *  — the service maps it to a `MedicationConsumptionEstimate` row. */
export interface ComputedConsumption {
  /** Total dispensed units the estimate assumes are in the patient's
   *  hands as of `computedAt`. */
  unitsOnHand: number;
  /** Units consumed per calendar day (= dose × frequency_per_day,
   *  unit-of-measure resolved per the prescription item). */
  unitsPerDay: number;
  /** Whole-day floor of `unitsOnHand / unitsPerDay`. */
  daysRemaining: number;
  /** ISO date `computedAt + daysRemaining` (no time-of-day). */
  runOutDate: string;
  /** The depletion-minus-5-days hint used to populate
   *  `recurring_prescription_plans.next_eligible_refill_date`. */
  nextEligibleRefillDate: string;
}

// ---------------------------------------------------------------------------
// Result shapes (service → route)
// ---------------------------------------------------------------------------

export interface ApprovedRefillResult {
  request: RefillRequest;
  plan: RecurringPrescriptionPlan;
  /** The fresh pharmacy_prescription_inbox row created by the
   *  approval flow. Carries `refill_request_id` back to this
   *  request for audit + downstream order linkage. */
  pharmacyInboxItemId: string;
  pharmacyTenantId: string;
  securedArtifactId?: string | null;
  securedRefillMinted?: boolean;
}

export interface RejectedRefillResult {
  request: RefillRequest;
  plan: RecurringPrescriptionPlan;
}
