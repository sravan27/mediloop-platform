import { MEDILOOP_API_BASE } from "@/lib/activeContext";

export type SubscriptionDisplayPlan = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  monthly_price_cents: number | null;
  annual_price_cents: number | null;
  status: string;
  is_public: boolean;
  display_order: number;
  target_role: string | null;
  metadata: Record<string, unknown> | null;
  displayFeatures: string[];
  displayServices: string[];
  technicalFeatures: Array<{
    key: string;
    name: string;
    category: string;
    value_type: string;
    value: string;
  }>;
};

export type ListSubscriptionPlansResponse = {
  success: boolean;
  role: string | null;
  plans: SubscriptionDisplayPlan[];
  error?: string;
};

/** Map JWT / membership role to `plans.metadata.target_role` used by the catalog. */
export function resolveSubscriptionPlanRole(
  profileRole: string | null | undefined,
): string {
  const role = (profileRole ?? "patient").trim().toLowerCase();
  if (
    role === "doctor" ||
    role === "cabinet_owner" ||
    role === "doctor_owner" ||
    role === "veterinarian" ||
    role === "dentist" ||
    role === "midwife"
  ) {
    return "doctor";
  }
  if (role === "pharmacist" || role === "pharmacy_owner") {
    return "pharmacist";
  }
  if (role.includes("clinic")) {
    return "clinic";
  }
  if (role === "hospital") {
    return "hospital";
  }
  return "patient";
}

export async function listSubscriptionPlansByRole(
  role: string,
): Promise<SubscriptionDisplayPlan[]> {
  const params = new URLSearchParams({ role });
  const res = await fetch(
    `${MEDILOOP_API_BASE}/api/subscriptions/plans?${params.toString()}`,
  );
  if (!res.ok) {
    throw new Error(`Failed to load subscription plans (${res.status})`);
  }
  const body = (await res.json()) as ListSubscriptionPlansResponse;
  if (!body.success) {
    throw new Error(body.error ?? "Failed to load subscription plans");
  }
  return body.plans ?? [];
}
