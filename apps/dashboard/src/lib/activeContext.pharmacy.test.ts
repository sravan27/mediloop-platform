import { describe, expect, it } from "vitest";
import {
  isPharmacyWorkspaceMembership,
  pickPharmacyWorkspace,
  resolveDefaultContext,
  resolveProfessionalRoleHint,
  type WorkspaceMembershipContext,
} from "./activeContext";

function membership(
  overrides: Partial<WorkspaceMembershipContext> & {
    membership_id: string;
    tenant_id: string;
    role: string;
    tenant_type?: string | null;
  },
): WorkspaceMembershipContext {
  return {
    membership_id: overrides.membership_id,
    tenant_id: overrides.tenant_id,
    role: overrides.role,
    status: overrides.status ?? "active",
    is_active: overrides.is_active ?? true,
    is_default: overrides.is_default ?? false,
    tenant: {
      id: overrides.tenant_id,
      name: overrides.tenant?.name ?? "Tenant",
      tenant_type:
        overrides.tenant_type ?? overrides.tenant?.tenant_type ?? "pharmacy",
      is_personal_health_owner:
        overrides.tenant?.is_personal_health_owner ?? false,
    },
  };
}

describe("pharmacy workspace helpers", () => {
  it("detects pharmacy operational memberships", () => {
    expect(
      isPharmacyWorkspaceMembership(
        membership({
          membership_id: "m1",
          tenant_id: "t1",
          role: "pharmacist",
          tenant_type: "pharmacy",
        }),
      ),
    ).toBe(true);
    expect(
      isPharmacyWorkspaceMembership(
        membership({
          membership_id: "m2",
          tenant_id: "t2",
          role: "patient",
          tenant_type: "personal_health",
        }),
      ),
    ).toBe(false);
  });

  it("accepts pharmacist role when tenant_type is not yet backfilled", () => {
    expect(
      isPharmacyWorkspaceMembership(
        membership({
          membership_id: "m-legacy",
          tenant_id: "t-legacy",
          role: "pharmacist",
          tenant_type: null,
        }),
      ),
    ).toBe(true);
  });

  it("infers pharmacist role from pharmacy membership when JWT is patient", () => {
    const memberships = [
      membership({
        membership_id: "ph-membership",
        tenant_id: "pharmacy-tenant",
        role: "pharmacist",
        tenant_type: "pharmacy",
      }),
      membership({
        membership_id: "personal-membership",
        tenant_id: "personal-tenant",
        role: "patient",
        tenant_type: "personal_health",
        is_default: true,
      }),
    ];

    expect(resolveProfessionalRoleHint("patient", memberships)).toBe(
      "pharmacist",
    );
    expect(resolveProfessionalRoleHint("pharmacist", memberships)).toBe(
      "pharmacist",
    );
  });

  it("prefers pharmacy tenant over personal health for pharmacists", () => {
    const memberships = [
      membership({
        membership_id: "ph-membership",
        tenant_id: "pharmacy-tenant",
        role: "pharmacist",
        tenant_type: "pharmacy",
        is_default: true,
      }),
      membership({
        membership_id: "personal-membership",
        tenant_id: "personal-tenant",
        role: "patient",
        tenant_type: "personal_health",
      }),
    ];

    expect(pickPharmacyWorkspace(memberships)).toEqual({
      membershipId: "ph-membership",
      tenantId: "pharmacy-tenant",
    });

    expect(
      resolveDefaultContext(memberships, null, {
        preferPharmacyWorkspace: true,
      }),
    ).toEqual({
      membershipId: "ph-membership",
      tenantId: "pharmacy-tenant",
    });
  });
});
