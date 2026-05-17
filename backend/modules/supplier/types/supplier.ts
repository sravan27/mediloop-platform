/**
 * Supplier domain types — Track A P0 foundation.
 */

export const SUPPLIER_TENANT_STATUSES = [
  "pending",
  "active",
  "suspended",
] as const;

export type SupplierTenantStatus = (typeof SUPPLIER_TENANT_STATUSES)[number];

export const PHARMACY_SUPPLIER_RELATIONSHIP_STATUSES = [
  "pending",
  "active",
  "suspended",
] as const;

export type PharmacySupplierRelationshipStatus =
  (typeof PHARMACY_SUPPLIER_RELATIONSHIP_STATUSES)[number];

export const SUPPLIER_MEMBERSHIP_ROLES = [
  "supplier_admin",
  "supplier_staff",
] as const;

export type SupplierMembershipRole = (typeof SUPPLIER_MEMBERSHIP_ROLES)[number];

export interface SupplierTenant {
  tenantId: string;
  legalName: string;
  tradingName: string | null;
  status: SupplierTenantStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PharmacySupplierRelationship {
  pharmacyTenantId: string;
  supplierTenantId: string;
  status: PharmacySupplierRelationshipStatus;
  buyerAccountCode: string | null;
  requestedByUserId: string | null;
  approvedByUserId: string | null;
  requestedAt: string;
  approvedAt: string | null;
  suspendedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
