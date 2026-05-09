/* @vitest-environment jsdom */
/**
 * Slice 9a — Verify that `usePasswordSignupV2` forwards `workplaceKind`,
 * `workplaceName`, and `pharmacyName` to `authClient.register`.
 *
 * The signup hook is the only thing that knows whether the user picked
 * cabinet vs clinic at signup; if it drops these fields the backend has
 * no way to set the right `tenant_type` on the new tenant. This test
 * locks that contract in place so a future refactor can't quietly
 * regress it.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { usePasswordSignupV2 } from "./usePasswordSignupV2";
import { authClient } from "@/services/authClient";

const { toastMock } = vi.hoisted(() => ({ toastMock: vi.fn() }));

vi.mock("@/components/ui/use-toast", () => ({
  toast: (...args: unknown[]) => toastMock(...args),
}));

const fakeRegisterResponse = {
  user: { id: "user-1", email: "doc@test.com" },
  access_token: undefined as string | undefined,
  requiresVerification: true,
};

describe("usePasswordSignupV2 — workplaceKind forwarding", () => {
  beforeEach(() => {
    toastMock.mockClear();
    vi.spyOn(authClient, "register").mockResolvedValue(
      fakeRegisterResponse as unknown as ReturnType<
        typeof authClient.register
      > extends Promise<infer T>
        ? T
        : never,
    );
    // Stop the hook from navigating away mid-test.
    vi.stubGlobal("location", { href: "" } as Location);
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("doctor + cabinet kind is forwarded to authClient.register", async () => {
    const { result } = renderHook(() => usePasswordSignupV2());

    await act(async () => {
      await result.current.signup("doc@test.com", "Pass1234!", "Dr Doe", "doctor", {
        workplaceKind: "cabinet",
        workplaceName: "Dr Doe Cabinet",
      });
    });

    expect(authClient.register).toHaveBeenCalledWith(
      "doc@test.com",
      "Pass1234!",
      "Dr Doe",
      "doctor",
      expect.objectContaining({
        workplaceKind: "cabinet",
        workplaceName: "Dr Doe Cabinet",
      }),
    );
  });

  it("doctor + clinic kind is forwarded to authClient.register", async () => {
    const { result } = renderHook(() => usePasswordSignupV2());

    await act(async () => {
      await result.current.signup("clinic@test.com", "Pass1234!", "Carla", "doctor", {
        workplaceKind: "clinic",
        workplaceName: "Centre Médical",
      });
    });

    expect(authClient.register).toHaveBeenCalledWith(
      "clinic@test.com",
      "Pass1234!",
      "Carla",
      "doctor",
      expect.objectContaining({
        workplaceKind: "clinic",
        workplaceName: "Centre Médical",
      }),
    );
  });

  it("pharmacist signup forwards workplaceKind=pharmacy", async () => {
    const { result } = renderHook(() => usePasswordSignupV2());

    await act(async () => {
      await result.current.signup("pharma@test.com", "Pass1234!", "Felix", "pharmacist", {
        workplaceKind: "pharmacy",
        pharmacyName: "Pharmacie du Centre",
      });
    });

    expect(authClient.register).toHaveBeenCalledWith(
      "pharma@test.com",
      "Pass1234!",
      "Felix",
      "pharmacist",
      expect.objectContaining({
        workplaceKind: "pharmacy",
        pharmacyName: "Pharmacie du Centre",
      }),
    );
  });

  it("patient signup omits workplaceKind", async () => {
    const { result } = renderHook(() => usePasswordSignupV2());

    await act(async () => {
      await result.current.signup("p@test.com", "Pass1234!", "Patty", "patient");
    });

    // Either the 5th arg is undefined or has no workplaceKind — both are fine.
    const call = (authClient.register as unknown as { mock: { calls: unknown[][] } }).mock.calls[0];
    const options = call[4] as { workplaceKind?: unknown } | undefined;
    expect(options?.workplaceKind).toBeUndefined();
  });
});
