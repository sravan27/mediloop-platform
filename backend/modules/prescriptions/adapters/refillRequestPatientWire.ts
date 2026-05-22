import type { RefillRequest } from "../types/index.ts";
import type { PatientVisibleRefillRequest } from "../types/refillReview.ts";

/** Strip internal prescriber fields for patient-facing APIs. */
export function toPatientVisibleRefillRequest(
  request: RefillRequest,
): PatientVisibleRefillRequest {
  return {
    id: request.id,
    recurringPlanId: request.recurringPlanId,
    prescriptionItemId: request.prescriptionItemId,
    patientId: request.patientId,
    triggeredBy: request.triggeredBy,
    status: request.status,
    reviewStatus: request.reviewStatus,
    pharmacyTenantId: request.pharmacyTenantId,
    resultingOrderId: request.resultingOrderId,
    doctorDecisionAt: request.doctorDecisionAt,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
}
