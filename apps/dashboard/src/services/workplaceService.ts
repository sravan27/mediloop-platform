/**
 * Slice 9d (workplace cluster) — workplaceService rewrite for the
 * Neon-backed `/api/me/workplaces` API.
 *
 * The legacy version of this file talked to two Supabase tables that
 * never made it to Neon (`public.workplaces`, `public.doctor_workplaces`).
 * After Slice 9b every workplace lives in `public.tenants` (with
 * `tenant_type` describing what kind of workplace it is) and a doctor's
 * relationship to each one lives in `public.user_tenants`.
 *
 * The two big behavioral shifts callers need to know about:
 *   1. There is no global "all workplaces" list anymore — a doctor only
 *      sees the workplaces they're a member of (their own cabinet/clinic
 *      plus anywhere they've been invited and accepted).
 *   2. There is no self-serve "add workplace" — joining a clinic happens
 *      by accepting an invitation (handled elsewhere). `addDoctorWorkplace`
 *      therefore no longer exists; `removeDoctorWorkplace` is now "leave".
 *
 * The function names and return shapes are kept stable where it makes
 * sense (`fetchDoctorWorkplaces`, `updatePrimaryWorkplace`,
 * `removeDoctorWorkplace`) so existing call sites don't need to change
 * everywhere at once.
 */

import { buildAuthHeaders } from "@/lib/activeContext";
import type { Workplace, WorkplaceType } from "@/types/workplace";

const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ||
  "http://localhost:8000";

interface MeWorkplaceTenant {
  id: string;
  name: string;
  tenant_type: string | null;
  schema: string | null;
  domain: string | null;
  is_personal_health_owner: boolean;
}

interface MeWorkplaceMembership {
  membership_id: string;
  tenant_id: string;
  role: string;
  status: string;
  is_active: boolean;
  is_primary: boolean;
  created_at: string;
  tenant: MeWorkplaceTenant;
}

interface MeWorkplacesResponse {
  workplaces: MeWorkplaceMembership[];
}

/**
 * Map the backend `tenant_type` enum to the loose `WorkplaceType` we
 * surface in the UI today. Anything we don't know about falls back to
 * 'other' so the UI never crashes on a future tenant_type value.
 */
function mapTenantTypeToWorkplaceType(t: string | null): WorkplaceType {
  switch ((t ?? "").toLowerCase()) {
    case "doctor_cabinet":
      return "cabinet";
    case "clinic":
      return "clinic";
    case "hospital":
      return "hospital";
    case "pharmacy":
      return "pharmacy";
    default:
      return "other";
  }
}

/**
 * Convert a single membership into the legacy `Workplace` shape so
 * existing call sites (which were Supabase-tied) keep rendering. We
 * stuff the `membership_id` into a non-public field so the caller can
 * pass it to `updatePrimaryWorkplace` / `removeDoctorWorkplace`.
 *
 * Note: the legacy `Workplace.id` was the workplace primary key in the
 * old Supabase table. We use `tenant_id` here — that's what the rest
 * of the codebase identifies a workplace by post-Slice 9b.
 */
function membershipToWorkplace(m: MeWorkplaceMembership): Workplace & {
  membership_id: string;
} {
  return {
    id: m.tenant_id,
    name: m.tenant.name,
    address: "",
    city: "",
    postal_code: "",
    phone: null,
    hours: null,
    created_at: m.created_at,
    updated_at: m.created_at,
    workplace_type: mapTenantTypeToWorkplaceType(m.tenant.tenant_type),
    description: null,
    is_primary: m.is_primary,
    membership_id: m.membership_id,
  };
}

async function meWorkplacesFetch(): Promise<MeWorkplacesResponse> {
  const res = await fetch(`${API_BASE_URL}/api/me/workplaces`, {
    method: "GET",
    headers: buildAuthHeaders({ "Content-Type": "application/json" }),
  });
  if (!res.ok) {
    throw new Error(`Failed to load workplaces (${res.status})`);
  }
  return (await res.json()) as MeWorkplacesResponse;
}

/**
 * Fetch all workplaces the current doctor is a member of.
 *
 * The `userId` parameter from the legacy API is now ignored — the
 * backend infers identity from the JWT. We keep the signature for
 * source compatibility.
 */
export const fetchDoctorWorkplaces = async (
  _userId?: string,
): Promise<Array<Workplace & { membership_id: string }>> => {
  try {
    const data = await meWorkplacesFetch();
    return (data.workplaces || []).map(membershipToWorkplace);
  } catch (error) {
    console.error("[workplaceService] fetchDoctorWorkplaces error:", error);
    return [];
  }
};

/**
 * Slice 9d note: in the new model, doctors can no longer see "every
 * workplace in the system" — that was a Supabase-era leak. The
 * function is preserved so legacy call sites don't break, but it now
 * just returns the doctor's own workplaces.
 */
export const fetchAllWorkplaces = async (): Promise<Workplace[]> => {
  return await fetchDoctorWorkplaces();
};

/**
 * Returns the tenant_id of the doctor's current primary workplace,
 * or null if they have none active.
 */
export const fetchPrimaryWorkplace = async (
  _userId?: string,
): Promise<string | null> => {
  const list = await fetchDoctorWorkplaces();
  return list.find((w) => w.is_primary)?.id ?? null;
};

/**
 * Set a workplace as the user's primary. The frontend used to pass
 * the workplace_id; the backend mutation works on membership_id, so we
 * do the lookup here for convenience.
 */
export const updatePrimaryWorkplace = async (
  _userId: string,
  workplaceTenantId: string,
): Promise<boolean> => {
  try {
    const list = await fetchDoctorWorkplaces();
    const target = list.find((w) => w.id === workplaceTenantId);
    if (!target) {
      console.error(
        "[workplaceService] updatePrimaryWorkplace: workplace not in user memberships",
        workplaceTenantId,
      );
      return false;
    }
    const res = await fetch(
      `${API_BASE_URL}/api/me/workplaces/${target.membership_id}/primary`,
      {
        method: "PATCH",
        headers: buildAuthHeaders({ "Content-Type": "application/json" }),
      },
    );
    return res.ok;
  } catch (error) {
    console.error("[workplaceService] updatePrimaryWorkplace error:", error);
    return false;
  }
};

/**
 * Slice 9d — self-serve "add workplace" no longer exists; you join a
 * workplace by accepting an invitation (Slice 9b-2). Kept as a stub
 * that fails fast so any old call site is loud about it.
 */
export const addDoctorWorkplace = async (): Promise<boolean> => {
  console.warn(
    "[workplaceService] addDoctorWorkplace is deprecated — workplaces now join via invitations",
  );
  return false;
};

/**
 * Leave a workplace (membership becomes status='left'). The backend
 * blocks leaving the personal-health workspace and the last remaining
 * workplace; both surface as 4xx and we throw so the UI can show a
 * meaningful error.
 */
export const removeDoctorWorkplace = async (
  _userId: string,
  workplaceTenantId: string,
): Promise<boolean> => {
  const list = await fetchDoctorWorkplaces();
  const target = list.find((w) => w.id === workplaceTenantId);
  if (!target) {
    throw new Error("Workplace not found in your memberships");
  }
  const res = await fetch(
    `${API_BASE_URL}/api/me/workplaces/${target.membership_id}/leave`,
    {
      method: "POST",
      headers: buildAuthHeaders({ "Content-Type": "application/json" }),
    },
  );
  if (!res.ok) {
    let message = "Failed to leave workplace";
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return true;
};

/**
 * Legacy helper: "what workplace is the doctor currently working at,
 * based on their availability schedule?"
 *
 * In the post-Slice 9b model the doctor's "current" workplace is the
 * active context tenant from the workspace switcher, not derived from
 * their availability table. We surface the primary workplace as a safe
 * default so existing call sites don't crash, but the UI should move
 * to `useWorkspaceContext()` for real-time selection.
 */
export const getCurrentWorkplaceByAvailability = async (
  _userId?: string,
): Promise<Workplace | null> => {
  try {
    const list = await fetchDoctorWorkplaces();
    return list.find((w) => w.is_primary) ?? list[0] ?? null;
  } catch (error) {
    console.error(
      "[workplaceService] getCurrentWorkplaceByAvailability error:",
      error,
    );
    return null;
  }
};

/**
 * Slice 9d — `fetchWorkplaceById`, `createWorkplace`, `updateWorkplace`
 * have no equivalent in the new model. Workplaces (tenants) are
 * created either via signup (Slice 9a) or implicitly when an admin
 * creates an account; CRUD against an arbitrary workplace by id is
 * not part of the user-facing API. We export thin shims that fail
 * gracefully so legacy callers don't crash.
 */
export const fetchWorkplaceById = async (
  id: string,
): Promise<Workplace | null> => {
  const list = await fetchDoctorWorkplaces();
  return list.find((w) => w.id === id) ?? null;
};

export const createWorkplace = async (): Promise<Workplace | null> => {
  console.warn(
    "[workplaceService] createWorkplace is deprecated — workplaces are created at signup or by admin invitation",
  );
  return null;
};

export const updateWorkplace = async (): Promise<boolean> => {
  console.warn(
    "[workplaceService] updateWorkplace is deprecated — use the workspace settings UI",
  );
  return false;
};
