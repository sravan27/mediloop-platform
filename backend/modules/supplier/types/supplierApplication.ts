export const SUPPLIER_APPLICATION_STATUSES = [
  "submitted",
  "under_review",
  "needs_more_info",
  "approved",
  "rejected",
  "tenant_created",
  "onboarded",
  "suspended",
] as const;

export type SupplierApplicationStatus =
  (typeof SUPPLIER_APPLICATION_STATUSES)[number];

export interface SupplierApplication {
  id: string;
  companyName: string;
  legalName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  businessRegistrationNumber: string | null;
  vatNumber: string | null;
  country: string;
  addressJson: Record<string, unknown> | null;
  productCategories: string[] | null;
  message: string | null;
  status: SupplierApplicationStatus;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdSupplierTenantId: string | null;
  pendingAdminInviteEmail: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupplierApplicationInput {
  companyName: string;
  legalName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  businessRegistrationNumber?: string | null;
  vatNumber?: string | null;
  country: string;
  addressJson?: Record<string, unknown> | null;
  productCategories?: string[] | null;
  message?: string | null;
}
