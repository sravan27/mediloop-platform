/**
 * Supplier module — B2B wholesaler Track A.
 */

export {
  type SupplierCapability,
  capabilitiesForSupplierRole,
  hasSupplierCapability,
  isSupplierMembershipRole,
} from "./authorization/supplierCapabilities.ts";

export {
  requireSupplierActor,
  requireSupplierCapability,
} from "./authorization/supplierAuthorization.ts";

export type { SupplierActor } from "./types/supplierActor.ts";

export {
  type SupplierTenant,
  type PharmacySupplierRelationship,
  type SupplierTenantStatus,
  type PharmacySupplierRelationshipStatus,
  type SupplierMembershipRole,
} from "./types/supplier.ts";

export {
  SupplierTenantRepository,
  supplierTenantRepository,
} from "./repositories/supplierTenantRepository.ts";

export {
  PharmacySupplierRelationshipRepository,
  pharmacySupplierRelationshipRepository,
} from "./repositories/pharmacySupplierRelationshipRepository.ts";
