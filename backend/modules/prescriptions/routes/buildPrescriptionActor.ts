import type { Context } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import type { PrescriptionActor } from "../services/prescriptionService.ts";

/**
 * Build a tenant-scoped actor from JWT user + resolved workspace context.
 * Uses membership `tenantRole` when present so capability checks match the
 * active pharmacy workspace, not only the global JWT role.
 */
export function buildPrescriptionActor(ctx: Context): PrescriptionActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;

  if (!user?.id || !active?.tenantId || !active?.membershipId) {
    return null;
  }

  const role = active.tenantRole?.trim() || user.role?.trim() || "";

  return {
    userId: user.id,
    role,
    tenantId: active.tenantId,
    membershipId: active.membershipId,
  };
}
