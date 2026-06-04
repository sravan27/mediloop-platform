import { buildAuthHeaders } from "@/lib/activeContext";

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

export type StripeConnectOnboardingStatus =
  | "not_started"
  | "pending_verification"
  | "action_required"
  | "ready_for_payouts"
  | "suspended";

export type StripeConnectAccount = {
  tenantId: string;
  jurisdiction: string;
  connectAccountType: string;
  stripeConnectAccountId: string | null;
  onboardingStatus: StripeConnectOnboardingStatus;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  requirementsCurrentlyDue: string[];
  lastConnectSyncAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StripeConnectStatusResponse = {
  account: StripeConnectAccount;
  statusLabel: string;
  connectEnabled: boolean;
};

async function authJsonHeaders(): Promise<HeadersInit> {
  return buildAuthHeaders({ "Content-Type": "application/json" });
}

export async function fetchStripeConnectStatusApi(): Promise<StripeConnectStatusResponse> {
  const res = await fetch(`${API_BASE}/api/billing/connect/status`, {
    headers: await authJsonHeaders(),
  });
  const data = (await res.json().catch(() => ({}))) as StripeConnectStatusResponse & {
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

export async function createStripeConnectOnboardingLinkApi(input: {
  returnUrl: string;
  refreshUrl?: string;
}): Promise<{ url: string; expiresAt: number; account: StripeConnectAccount }> {
  const res = await fetch(`${API_BASE}/api/billing/connect/onboarding-link`, {
    method: "POST",
    headers: await authJsonHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    url?: string;
    expiresAt?: number;
    account?: StripeConnectAccount;
  };
  if (!res.ok) throw new Error(data.error || res.statusText);
  return {
    url: data.url!,
    expiresAt: data.expiresAt!,
    account: data.account!,
  };
}

export async function syncStripeConnectStatusApi(): Promise<StripeConnectStatusResponse> {
  const res = await fetch(`${API_BASE}/api/billing/connect/sync`, {
    method: "POST",
    headers: await authJsonHeaders(),
  });
  const data = (await res.json().catch(() => ({}))) as StripeConnectStatusResponse & {
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}
