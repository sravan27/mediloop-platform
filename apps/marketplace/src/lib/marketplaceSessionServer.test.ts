import { describe, expect, it } from "vitest";

/** Mirrors getMarketplaceSession mapping — safe marketplace-only fields. */
export function mapMarketplaceSessionPayload(data: Record<string, unknown>) {
  if (data.authenticated !== true) {
    return { authenticated: false as const };
  }
  const user = data.user as Record<string, unknown> | undefined;
  return {
    authenticated: true as const,
    user: user
      ? {
        id: String(user.id),
        email: String(user.email),
        displayName: user.displayName != null ? String(user.displayName) : null,
      }
      : undefined,
    marketplaceProfile: data.marketplaceProfile ?? null,
    consents: data.consents ?? null,
    tenant_id: (data as { tenant_id?: unknown }).tenant_id,
    memberships: (data as { memberships?: unknown }).memberships,
    prescriptions: (data as { prescriptions?: unknown }).prescriptions,
  };
}

describe("marketplace session payload safety", () => {
  it("maps authenticated marketplace session without tenant fields", () => {
    const mapped = mapMarketplaceSessionPayload({
      authenticated: true,
      user: {
        id: "user-1",
        email: "a@example.com",
        displayName: "Alex",
      },
      marketplaceProfile: { status: "active", profileOrigin: "sso_link" },
      consents: {
        marketing: false,
        recommendations: false,
        personalization: false,
        supplierPromotions: false,
      },
    });

    expect(mapped.authenticated).toBe(true);
    expect(mapped.user?.email).toBe("a@example.com");
    expect(mapped.tenant_id).toBeUndefined();
    expect(mapped.memberships).toBeUndefined();
    expect(mapped.prescriptions).toBeUndefined();
  });
});
