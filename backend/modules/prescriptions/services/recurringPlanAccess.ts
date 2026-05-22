/**
 * Recurring-plan read access checks (patient + prescriber tenant).
 */

import { PrescriptionServiceError } from "./errors.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";
import type {
  Prescription,
  RecurringPrescriptionPlan,
} from "../types/index.ts";

export function assertActorCanReadRecurringPlan(
  actor: PrescriptionActor,
  plan: RecurringPrescriptionPlan,
  prescription: Pick<
    Prescription,
    "patientId" | "professionalTenantId"
  > | null,
): void {
  if (!prescription) {
    throw PrescriptionServiceError.notFound(
      "plan_not_found",
      "Recurring plan does not exist.",
    );
  }
  const role = actor.role.toLowerCase();
  if (role === "patient") {
    if (plan.patientId !== actor.userId) {
      throw PrescriptionServiceError.notFound(
        "plan_not_found",
        "Recurring plan does not exist.",
      );
    }
    return;
  }
  if (role === "doctor" || role === "veterinarian") {
    if (prescription.professionalTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "plan_not_found",
        "Recurring plan does not exist.",
      );
    }
    return;
  }
  if (role === "superadmin") return;
  throw PrescriptionServiceError.forbidden(
    "role_cannot_read_plan",
    "Your role cannot read this recurring plan.",
  );
}
