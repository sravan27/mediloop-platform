/* @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { ConnectivityError } from "@/lib/network/connectivity";
import { usePasswordLoginV2 } from "./usePasswordLoginV2";
import { authClient } from "@/services/authClient";

const { toastMock } = vi.hoisted(() => ({
  toastMock: vi.fn(),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: (...args: unknown[]) => toastMock(...args),
}));

vi.mock("@/utils/auth/getDashboardRouteByRole", () => ({
  getDashboardRouteByRole: () => "/dashboard",
}));

describe("usePasswordLoginV2 — connectivity errors", () => {
  beforeEach(() => {
    toastMock.mockClear();
    vi.spyOn(authClient, "login").mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.mocked(console.error).mockRestore();
    vi.mocked(console.log).mockRestore();
  });

  it("toast Connection problem when login throws ConnectivityError", async () => {
    vi.spyOn(authClient, "login").mockRejectedValue(
      new ConnectivityError("You appear to be offline."),
    );

    const { result } = renderHook(() => usePasswordLoginV2());

    await act(async () => {
      await result.current.login("a@b.com", "pw");
    });

    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "destructive",
        title: "Connection problem",
        description: "You appear to be offline.",
      }),
    );
    expect(result.current.error).toContain("offline");
  });

  it("toast Connection problem when login throws TypeError Failed to fetch", async () => {
    vi.spyOn(authClient, "login").mockRejectedValue(
      new TypeError("Failed to fetch"),
    );

    const { result } = renderHook(() => usePasswordLoginV2());

    await act(async () => {
      await result.current.login("a@b.com", "pw");
    });

    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Connection problem",
        variant: "destructive",
      }),
    );
    expect(result.current.error).toBeTruthy();
  });

  it("toast Login failed (not Connection problem) for invalid credentials message", async () => {
    vi.spyOn(authClient, "login").mockRejectedValue(
      new Error("Invalid email or password"),
    );

    const { result } = renderHook(() => usePasswordLoginV2());

    await act(async () => {
      await result.current.login("a@b.com", "pw");
    });

    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Login failed",
        variant: "destructive",
      }),
    );
    expect(toastMock.mock.calls[0][0]).not.toMatchObject({
      title: "Connection problem",
    });
    expect(result.current.error).toContain("Invalid email or password");
  });
});
