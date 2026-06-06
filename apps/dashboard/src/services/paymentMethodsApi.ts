import { buildAuthHeaders } from "@/lib/activeContext";

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

export type PatientPaymentMethod = {
  id: string;
  stripePaymentMethodId: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
  billingName: string | null;
  nickname: string | null;
  cardTheme: "dark" | "light";
  isDefault: boolean;
  createdAt: string;
};

async function authJsonHeaders(): Promise<HeadersInit> {
  return buildAuthHeaders({ "Content-Type": "application/json" });
}

export async function fetchPatientPaymentMethodsApi(): Promise<
  PatientPaymentMethod[]
> {
  const res = await fetch(`${API_BASE}/api/me/payment-methods`, {
    headers: await authJsonHeaders(),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    paymentMethods?: PatientPaymentMethod[];
  };
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data.paymentMethods ?? [];
}

export async function createPaymentMethodSetupSessionApi(opts?: {
  returnView?: "payments" | "profile";
}): Promise<{
  url: string;
  sessionId: string;
}> {
  const res = await fetch(`${API_BASE}/api/me/payment-methods/setup-session`, {
    method: "POST",
    headers: await authJsonHeaders(),
    body: JSON.stringify(opts ?? {}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    url?: string;
    sessionId?: string;
  };
  if (!res.ok) throw new Error(data.error || res.statusText);
  if (!data.url || !data.sessionId) {
    throw new Error("Invalid setup session response");
  }
  return { url: data.url, sessionId: data.sessionId };
}

export async function syncPatientPaymentMethodsApi(
  sessionId: string,
): Promise<PatientPaymentMethod[]> {
  const res = await fetch(`${API_BASE}/api/me/payment-methods/sync`, {
    method: "POST",
    headers: await authJsonHeaders(),
    body: JSON.stringify({ sessionId }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    paymentMethods?: PatientPaymentMethod[];
  };
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data.paymentMethods ?? [];
}

export async function setDefaultPaymentMethodApi(
  id: string,
): Promise<PatientPaymentMethod> {
  const res = await fetch(`${API_BASE}/api/me/payment-methods/${id}/default`, {
    method: "PATCH",
    headers: await authJsonHeaders(),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    paymentMethod?: PatientPaymentMethod;
  };
  if (!res.ok) throw new Error(data.error || res.statusText);
  if (!data.paymentMethod) throw new Error("Missing payment method in response");
  return data.paymentMethod;
}

export async function removePaymentMethodApi(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/me/payment-methods/${id}`, {
    method: "DELETE",
    headers: await authJsonHeaders(),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error || res.statusText);
}

export async function updatePaymentMethodApi(
  id: string,
  input: { nickname?: string | null; cardTheme?: "dark" | "light" },
): Promise<PatientPaymentMethod> {
  const res = await fetch(`${API_BASE}/api/me/payment-methods/${id}`, {
    method: "PATCH",
    headers: await authJsonHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    paymentMethod?: PatientPaymentMethod;
  };
  if (!res.ok) throw new Error(data.error || res.statusText);
  if (!data.paymentMethod) throw new Error("Missing payment method in response");
  return data.paymentMethod;
}
