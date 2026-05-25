import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useEffectiveWorkspaceRole } from "./useEffectiveWorkspaceRole";

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/hooks/auth/useWorkspaceContext", () => ({
  useWorkspaceContext: vi.fn(),
}));

import { useAuth } from "@/hooks/auth/useAuth";
import { useWorkspaceContext } from "@/hooks/auth/useWorkspaceContext";

describe("useEffectiveWorkspaceRole", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("prefers active delivery membership over patient JWT", () => {
    vi.mocked(useAuth).mockReturnValue({
      userRole: "patient",
    } as ReturnType<typeof useAuth>);
    vi.mocked(useWorkspaceContext).mockReturnValue({
      activeMembership: {
        membership_id: "m1",
        tenant_id: "t1",
        role: "delivery_courier",
        status: "active",
        is_active: true,
        is_default: true,
        tenant: { id: "t1", name: "Del", tenant_type: "delivery_partner" },
      },
      memberships: [],
    } as ReturnType<typeof useWorkspaceContext>);

    const { result } = renderHook(() => useEffectiveWorkspaceRole());
    expect(result.current.role).toBe("delivery_courier");
  });

  it("does not throw when active membership is null", () => {
    vi.mocked(useAuth).mockReturnValue({
      userRole: "doctor",
    } as ReturnType<typeof useAuth>);
    vi.mocked(useWorkspaceContext).mockReturnValue({
      activeMembership: null,
      memberships: [],
    } as ReturnType<typeof useWorkspaceContext>);

    const { result } = renderHook(() => useEffectiveWorkspaceRole());
    expect(result.current.role).toBe("doctor");
  });
});
