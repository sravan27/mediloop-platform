/** PR-18 — Supplier developer platform types (API keys, scopes, webhooks). */

export const MARKETPLACE_SUPPLIER_API_KEY_SCOPES = [
  "supplier.catalog.read",
  "supplier.catalog.write",
  "supplier.stock.read",
  "supplier.stock.write",
  "supplier.orders.read",
  "supplier.webhooks.manage",
] as const;

export type MarketplaceSupplierApiKeyScope =
  typeof MARKETPLACE_SUPPLIER_API_KEY_SCOPES[number];

export type MarketplaceSupplierApiKeyStatus = "active" | "revoked" | "expired";

export type MarketplaceSupplierApiKeyRecord = {
  id: string;
  sellerTenantId: string;
  name: string;
  keyPrefix: string;
  maskedKey: string;
  scopes: MarketplaceSupplierApiKeyScope[];
  status: MarketplaceSupplierApiKeyStatus;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdByUserId: string | null;
  createdAt: string;
  revokedAt: string | null;
};

export type ResolvedMarketplaceSupplierApiKey = {
  apiKeyId: string;
  sellerTenantId: string;
  scopes: MarketplaceSupplierApiKeyScope[];
};

export const SUPPLIER_WEBHOOK_EVENT_TYPES = [
  "marketplace.order.paid",
  "marketplace.fulfilment.created",
  "marketplace.fulfilment.accepted",
  "marketplace.fulfilment.ready",
  "marketplace.return.requested",
  "marketplace.review.submitted",
  "marketplace.stock.low",
  "marketplace.stock.out",
] as const;

export type SupplierWebhookEventType =
  typeof SUPPLIER_WEBHOOK_EVENT_TYPES[number];

export type SupplierWebhookEndpointStatus = "active" | "disabled" | "failed";

export type SupplierWebhookDeliveryStatus = "pending" | "delivered" | "failed";

export type SupplierWebhookEndpointRecord = {
  id: string;
  sellerTenantId: string;
  url: string;
  description: string | null;
  eventTypes: SupplierWebhookEventType[];
  status: SupplierWebhookEndpointStatus;
  createdAt: string;
  updatedAt: string;
  disabledAt: string | null;
};

export type SupplierWebhookDeliveryRecord = {
  id: string;
  endpointId: string;
  sellerTenantId: string;
  eventType: SupplierWebhookEventType;
  status: SupplierWebhookDeliveryStatus;
  attemptCount: number;
  responseStatus: number | null;
  responseBodyPreview: string | null;
  createdAt: string;
  deliveredAt: string | null;
  failedAt: string | null;
};
