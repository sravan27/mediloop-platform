import { describe, expect, it } from "vitest";
import {
  isDeliveryWorkspaceMembership,
  isPharmacyWorkspaceMembership,
  type WorkspaceMembershipContext,
} from "@/lib/activeContext";

function isStoredContextValid(
  memberships: WorkspaceMembershipContext[],
  stored: { membershipId: string; tenantId: string },
): boolean {
  return memberships.some(
    (m) =>
      m.membership_id === stored.membershipId &&
      m.tenant_id === stored.tenantId &&
      m.is_active &&
      m.status === "active",
  );
}

describe("stale workspace localStorage recovery", () => {
  const activePharmacy: WorkspaceMembershipContext = {
    membership_id: "m-ph",
    tenant_id: "t-ph",
    role: "pharmacist",
    status: "active",
    is_active: true,
    is_default: true,
    tenant: { id: "t-ph", name: "Pharmacy", tenant_type: "pharmacy" },
  };

  it("rejects revoked membership ids from storage", () => {
    const memberships = [
      {
        ...activePharmacy,
        membership_id: "m-new",
        is_default: true,
      },
    ];
    expect(
      isStoredContextValid(memberships, {
        membershipId: "m-ph",
        tenantId: "t-ph",
      }),
    ).toBe(false);
  });

  it("accepts active pharmacy and delivery memberships", () => {
    const delivery: WorkspaceMembershipContext = {
      membership_id: "m-del",
      tenant_id: "t-del",
      role: "delivery_courier",
      status: "active",
      is_active: true,
      is_default: false,
      tenant: { id: "t-del", name: "Courier", tenant_type: "delivery_partner" },
    };
    expect(isPharmacyWorkspaceMembership(activePharmacy)).toBe(true);
    expect(isDeliveryWorkspaceMembership(delivery)).toBe(true);
    expect(
      isStoredContextValid([activePharmacy, delivery], {
        membershipId: "m-del",
        tenantId: "t-del",
      }),
    ).toBe(true);
  });
});
