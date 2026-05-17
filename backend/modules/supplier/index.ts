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

export {
  SupplierOrderViewService,
  supplierOrderViewService,
} from "./services/supplierOrderViewService.ts";

export {
  SupplierOrderFulfillmentService,
  supplierOrderFulfillmentService,
} from "./services/supplierOrderFulfillmentService.ts";

export type {
  SanitizedSupplierOrderDetail,
  SanitizedSupplierOrderListItem,
  SUPPLIER_ORDER_FORBIDDEN_RESPONSE_KEYS,
} from "./types/supplierOrderViews.ts";

export { supplierOrdersRoutes } from "./routes/supplierOrders.ts";
export { supplierProductsRoutes } from "./routes/supplierProducts.ts";
export {
  SupplierCatalogService,
  supplierCatalogService,
} from "./services/supplierCatalogService.ts";
