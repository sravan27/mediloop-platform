import { buildAuthHeaders } from "@/lib/activeContext";
import type { NationalLinkStatus } from "@/lib/nationalBillingCopy";

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

export type NationalProviderLink = {
  id: string;
  tenantId: string;
  jurisdiction: "LU" | "FR";
  nationalProviderId: string | null;
  nationalEstablishmentId: string | null;
  nationalLinkStatus: NationalLinkStatus;
  verifiedAt: string | null;
  lastCheckedAt: string | null;
  verificationSource: string | null;
  verificationNotes: string | null;
  updatedAt: string;
};

async function authJsonHeaders(): Promise<HeadersInit> {
  return buildAuthHeaders({ "Content-Type": "application/json" });
}

export async function fetchNationalBillingStatusApi(): Promise<NationalProviderLink> {
  const res = await fetch(`${API_BASE}/api/national-billing/status`, {
    headers: await authJsonHeaders(),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    link?: NationalProviderLink;
  };
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data.link!;
}

export async function submitNationalBillingLinkApi(input: {
  jurisdiction: "LU" | "FR";
  nationalProviderId: string;
  nationalEstablishmentId?: string | null;
}): Promise<NationalProviderLink> {
  const res = await fetch(`${API_BASE}/api/national-billing/link`, {
    method: "POST",
    headers: await authJsonHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    link?: NationalProviderLink;
  };
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data.link!;
}
