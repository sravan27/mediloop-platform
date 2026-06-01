import { buildAuthHeaders } from "@/lib/activeContext";
import type { UserProfile } from "@/types/user";

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

export async function patchAppProfile(body: {
  full_name?: string;
  date_of_birth?: string | null;
  cns_number?: string | null;
  cns_card_front_url?: string | null;
  cns_card_back_url?: string | null;
  professional_title?: string | null;
  allow_third_party_ocr?: boolean;
}): Promise<{ profile: UserProfile; permissions: string[] }> {
  const res = await fetch(`${API_BASE}/api/auth/profile`, {
    method: "PATCH",
    headers: await buildAuthHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    profile?: UserProfile;
    permissions?: string[];
  };
  if (!res.ok) {
    throw new Error(data.error || res.statusText || "Profile update failed");
  }
  if (!data.profile) {
    throw new Error("Invalid profile response");
  }
  return {
    profile: data.profile,
    permissions: Array.isArray(data.permissions) ? data.permissions : [],
  };
}
