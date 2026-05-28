import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export type SupplierApiKeyScope =
  | "supplier.catalog.read"
  | "supplier.catalog.write"
  | "supplier.catalog.import";

export interface SupplierApiKeyItem {
  id: string;
  supplierTenantId: string;
  name: string;
  keyPrefix: string | null;
  maskedKey: string;
  scopes: SupplierApiKeyScope[];
  status: "active" | "revoked";
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierApiKeyCreateResponse {
  key: SupplierApiKeyItem;
  apiKey: string;
  message: string;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(await buildAuthHeaders()),
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new PrescriptionsApiError(
      (body as { error?: string }).error ?? res.statusText,
      res.status,
      (body as { code?: string }).code,
    );
  }
  return body as T;
}

export async function listSupplierApiKeys(): Promise<{ items: SupplierApiKeyItem[] }> {
  return await fetchJson(`${MEDILOOP_API_BASE}/api/supplier/api-keys`);
}

export async function createSupplierApiKey(input: {
  name: string;
  scopes: SupplierApiKeyScope[];
}): Promise<SupplierApiKeyCreateResponse> {
  return await fetchJson(`${MEDILOOP_API_BASE}/api/supplier/api-keys`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function revokeSupplierApiKey(keyId: string): Promise<{ key: SupplierApiKeyItem }> {
  return await fetchJson(
    `${MEDILOOP_API_BASE}/api/supplier/api-keys/${encodeURIComponent(keyId)}/revoke`,
    { method: "POST" },
  );
}

