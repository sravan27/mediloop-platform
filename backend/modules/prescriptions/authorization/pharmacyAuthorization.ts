/**
 * Pharmacy authorization helpers — capability checks on top of tenant-scoped actors.
 */

import { PrescriptionServiceError } from "../services/errors.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";
import {
  type PharmacyCapability,
  hasPharmacyCapability,
} from "./pharmacyCapabilities.ts";

const PHARMACY_ROLES: ReadonlySet<string> = new Set([
  "pharmacist",
  "pharmacy_owner",
]);

/**
 * Base pharmacy actor guard (active workspace + pharmacy role).
 */
export function requirePharmacyActor(actor: PrescriptionActor): void {
  if (!actor.tenantId || !actor.membershipId) {
    throw PrescriptionServiceError.unauthorized(
      "missing_active_context",
      "An active pharmacy workspace is required.",
    );
  }
  if (!PHARMACY_ROLES.has(actor.role.toLowerCase())) {
    throw PrescriptionServiceError.forbidden(
      "role_cannot_access_pharmacy",
      "Only pharmacy staff can access this resource.",
    );
  }
}

/**
 * Pharmacy actor + explicit capability (PR C supplier/reorder foundation).
 */
export function requirePharmacyCapability(
  actor: PrescriptionActor,
  capability: PharmacyCapability,
): void {
  requirePharmacyActor(actor);
  if (!hasPharmacyCapability(actor.role, capability)) {
    throw PrescriptionServiceError.forbidden(
      "missing_pharmacy_capability",
      `This action requires the '${capability}' capability.`,
      { capability, role: actor.role },
    );
  }
}
