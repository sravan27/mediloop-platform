export const SUPPLIER_API_KEY_SCOPES = [
  "supplier.catalog.read",
  "supplier.catalog.write",
  "supplier.catalog.import",
  /** Prepared for future supplier marketplace API — not enabled on existing keys by default. */
  "supplier.marketplace.read",
  "supplier.marketplace.write",
  "supplier.marketplace.publish",
] as const;

export type SupplierApiKeyScope = (typeof SUPPLIER_API_KEY_SCOPES)[number];

export type SupplierApiKeyStatus = "active" | "revoked";

export interface SupplierApiKeyRecord {
  id: string;
  supplierTenantId: string;
  name: string;
  keyPrefix: string | null;
  maskedKey: string;
  scopes: SupplierApiKeyScope[];
  status: SupplierApiKeyStatus;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResolvedSupplierApiKey {
  apiKeyId: string;
  supplierTenantId: string;
  scopes: SupplierApiKeyScope[];
}
