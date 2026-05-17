/**
 * Supplier workspace actor — mirrors PrescriptionActor for B2B portal routes (P1+).
 */

export interface SupplierActor {
  userId: string;
  /** Membership role on supplier tenant (supplier_admin | supplier_staff). */
  role: string;
  supplierTenantId: string;
  membershipId: string;
  requestId?: string | null;
}
