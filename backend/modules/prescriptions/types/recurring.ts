import type {
  RecurringPlanCycleType,
  RecurringPlanStatus,
  RefillRequestStatus,
} from "./statuses.ts";

export interface RecurringPrescriptionPlan {
  id: string;
  prescriptionId: string;
  prescriptionItemId: string;
  patientId: string;
  cycleType: RecurringPlanCycleType;
  cycleDays: number | null;
  totalAllowedRefills: number;
  refillsUsed: number;
  startDate: string;
  endDate: string | null;
  nextEligibleRefillDate: string | null;
  status: RecurringPlanStatus;
  requiresDoctorApprovalEachTime: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type RefillRequestTriggeredBy = "patient" | "system" | "pharmacist";

export interface RefillRequest {
  id: string;
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  triggeredBy: RefillRequestTriggeredBy;
  status: RefillRequestStatus;
  pharmacyTenantId: string | null;
  resultingOrderId: string | null;
  doctorDecisionUserId: string | null;
  doctorDecisionAt: string | null;
  doctorRejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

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

// ---------------------------------------------------------------------------
// Input shapes for Phase 5 services
// ---------------------------------------------------------------------------

export interface CreateRecurringPlanInput {
  prescriptionId: string;
  prescriptionItemId: string;
  patientId: string;
  cycleType: RecurringPlanCycleType;
  cycleDays?: number | null;
  totalAllowedRefills: number;
  startDate?: string;
  endDate?: string | null;
  requiresDoctorApprovalEachTime?: boolean;
  notes?: string | null;
}

export interface CreateRefillRequestInput {
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  triggeredBy: RefillRequestTriggeredBy;
  pharmacyTenantId?: string | null;
}
