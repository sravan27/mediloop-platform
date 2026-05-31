/**
 * Prescription routing — who may route and how pharmacy targets resolve.
 */
import type { Prescription } from "../types/index.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";
import { PRESCRIBER_INTERNAL_STATUSES } from "./visibility.ts";

const PRESCRIBER_ROUTING_ROLES: ReadonlySet<string> = new Set([
  "doctor",
  "veterinarian",
  "dentist",
  "midwife",
  "cabinet_owner",
  "doctor_owner",
  "superadmin",
]);

export function isPatientRoutingActor(actor: PrescriptionActor): boolean {
  return actor.role?.toLowerCase() === "patient";
}

export function isPrescriberRoutingActor(actor: PrescriptionActor): boolean {
  const role = actor.role?.toLowerCase() ?? "";
  return PRESCRIBER_ROUTING_ROLES.has(role);
}

export function canActorRoutePrescription(
  rx: Prescription,
  actor: PrescriptionActor,
): boolean {
  if (isPatientRoutingActor(actor)) {
    return rx.patientId === actor.userId;
  }
  if (isPrescriberRoutingActor(actor)) {
    return Boolean(actor.tenantId) &&
      rx.professionalTenantId === actor.tenantId;
  }
  return false;
}

/** Patient whose default pharmacy is used when resolving the target. */
export function routingPatientUserId(
  rx: Prescription,
  _actor: PrescriptionActor,
): string {
  return rx.patientId;
}

export { PRESCRIBER_INTERNAL_STATUSES };
