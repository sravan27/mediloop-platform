import { Context } from "oak";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import { isSupplierMembershipRole } from "../authorization/supplierCapabilities.ts";
import type { SupplierActor } from "../types/supplierActor.ts";

export function buildSupplierActor(ctx: Context): SupplierActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;

  if (!user?.id || !active?.tenantId || !active?.membershipId) {
    return null;
  }

  const membershipRole = active.tenantRole?.toLowerCase() ?? "";
  const role = isSupplierMembershipRole(membershipRole)
    ? membershipRole
    : (user.role ?? "").toLowerCase();

  return {
    userId: user.id,
    role,
    supplierTenantId: active.tenantId,
    membershipId: active.membershipId,
  };
}

export function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
    };
    return;
  }
  console.error("[supplierProcurementAliases] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error" };
}

export async function requireSupplierMembership(ctx: Context): Promise<boolean> {
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;
  if (!active?.tenantRole || !isSupplierMembershipRole(active.tenantRole)) {
    ctx.response.status = 403;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Forbidden",
      code: "role_cannot_access_supplier",
    };
    return false;
  }
  return true;
}
