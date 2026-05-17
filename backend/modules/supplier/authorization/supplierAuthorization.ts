/**
 * Supplier authorization — capability checks on supplier workspace actors.
 */

import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  type SupplierCapability,
  hasSupplierCapability,
  isSupplierMembershipRole,
} from "./supplierCapabilities.ts";
import type { SupplierActor } from "../types/supplierActor.ts";

/**
 * Base supplier actor guard (active workspace + supplier membership role).
 */
export function requireSupplierActor(actor: SupplierActor): void {
  if (!actor.supplierTenantId || !actor.membershipId) {
    throw PrescriptionServiceError.unauthorized(
      "missing_active_context",
      "An active supplier workspace is required.",
    );
  }
  if (!isSupplierMembershipRole(actor.role)) {
    throw PrescriptionServiceError.forbidden(
      "role_cannot_access_supplier",
      "Only supplier staff can access this resource.",
    );
  }
}

/**
 * Supplier actor + explicit capability (P0 foundation for P1 routes).
 */
export function requireSupplierCapability(
  actor: SupplierActor,
  capability: SupplierCapability,
): void {
  requireSupplierActor(actor);
  if (!hasSupplierCapability(actor.role, capability)) {
    throw PrescriptionServiceError.forbidden(
      "missing_supplier_capability",
      `This action requires the '${capability}' capability.`,
      { capability, role: actor.role },
    );
  }
}
