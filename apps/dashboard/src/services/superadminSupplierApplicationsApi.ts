import { buildAuthHeaders } from "@/lib/activeContext";

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

export type SupplierApplicationStatus =
  | "submitted"
  | "under_review"
  | "needs_more_info"
  | "approved"
  | "rejected"
  | "tenant_created"
  | "onboarded"
  | "suspended";

export interface SuperadminSupplierApplication {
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
  reviewNote: string | null;
  createdSupplierTenantId: string | null;
  pendingAdminInviteEmail: string | null;
  createdAt: string;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: await buildAuthHeaders({
      "Content-Type": "application/json",
      ...(init?.headers as HeadersInit | undefined),
    }),
  });
  const data = await res.json().catch(() => ({})) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data as T;
}

export async function listSuperadminSupplierApplications(): Promise<SuperadminSupplierApplication[]> {
  const data = await requestJson<{ items: SuperadminSupplierApplication[] }>(
    "/api/superadmin/supplier-applications",
  );
  return data.items ?? [];
}

export async function getSuperadminSupplierApplication(
  id: string,
): Promise<SuperadminSupplierApplication> {
  const data = await requestJson<{ item: SuperadminSupplierApplication }>(
    `/api/superadmin/supplier-applications/${id}`,
  );
  return data.item;
}

export async function transitionSuperadminSupplierApplication(
  id: string,
  action: "mark-under-review" | "request-more-info" | "approve" | "reject",
  reviewNote?: string,
): Promise<SuperadminSupplierApplication> {
  const data = await requestJson<{ item: SuperadminSupplierApplication }>(
    `/api/superadmin/supplier-applications/${id}/${action}`,
    {
      method: "POST",
      body: JSON.stringify({ reviewNote: reviewNote ?? null }),
    },
  );
  return data.item;
}

export async function createTenantForSupplierApplication(
  id: string,
): Promise<SuperadminSupplierApplication> {
  const data = await requestJson<{ item: SuperadminSupplierApplication }>(
    `/api/superadmin/supplier-applications/${id}/create-tenant`,
    { method: "POST", body: "{}" },
  );
  return data.item;
}
