/**
 * PR-10 — Build actor for marketplace seller fulfilment routes.
 *
 * Supports pharmacy and supplier tenant workspaces via activeContext headers.
 */

import type { Context } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { isSupplierMembershipRole } from "../../supplier/authorization/supplierCapabilities.ts";
import type { MarketplaceSellerActor } from "../types/sellerFulfilment.ts";

const PHARMACY_SELLER_ROLES = new Set(["pharmacist", "pharmacy_owner"]);

export async function buildMarketplaceSellerActor(
  ctx: Context,
): Promise<MarketplaceSellerActor | null> {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;

  if (!user?.id || !active?.tenantId || !active?.membershipId) {
    return null;
  }

  const tenantResult = await postgresService.query(
    `SELECT tenant_type FROM public.tenants WHERE id = $1::uuid LIMIT 1`,
    [active.tenantId],
  );
  if (!tenantResult.rows.length) return null;

  const tenantType = String(
    (tenantResult.rows[0] as { tenant_type: string }).tenant_type,
  ).toLowerCase();

  const role = (active.tenantRole ?? user.role ?? "").toLowerCase();

  if (tenantType === "supplier") {
    if (!isSupplierMembershipRole(role)) return null;
  } else if (tenantType === "pharmacy") {
    if (!PHARMACY_SELLER_ROLES.has(role)) return null;
  } else {
    return null;
  }

  return {
    userId: user.id,
    tenantId: active.tenantId,
    membershipId: active.membershipId,
    tenantType: tenantType as "pharmacy" | "supplier",
    role,
  };
}
