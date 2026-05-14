/* @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { ConnectivityError } from "@/lib/network/connectivity";
import { usePasswordSignupV2 } from "./usePasswordSignupV2";
import { authClient } from "@/services/authClient";

const { toastMock } = vi.hoisted(() => ({
  toastMock: vi.fn(),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: (...args: unknown[]) => toastMock(...args),
}));

describe("usePasswordSignupV2 — connectivity errors", () => {
  beforeEach(() => {
    toastMock.mockClear();
    vi.spyOn(authClient, "register").mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.mocked(console.error).mockRestore();
    vi.mocked(console.log).mockRestore();
  });

  it("toast Connection problem when register throws ConnectivityError", async () => {
    vi.spyOn(authClient, "register").mockRejectedValue(
      new ConnectivityError("Can't reach the server."),
    );

    const { result } = renderHook(() => usePasswordSignupV2());

    await act(async () => {
      await result.current.signup("a@b.com", "pw", "Name", "patient");
    });

    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "destructive",
        title: "Connection problem",
      }),
    );
    expect(result.current.error).toContain("server");
  });

  it("toast Connection problem when register throws TypeError Failed to fetch", async () => {
    vi.spyOn(authClient, "register").mockRejectedValue(
      new TypeError("Failed to fetch"),
    );

    const { result } = renderHook(() => usePasswordSignupV2());

    await act(async () => {
      await result.current.signup("a@b.com", "pw", "Name", "patient");
    });

    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Connection problem",
      }),
    );
  });

  it("toast Registration failed for normal API error", async () => {
    vi.spyOn(authClient, "register").mockRejectedValue(
      new Error("An account with this email already exists"),
    );

    const { result } = renderHook(() => usePasswordSignupV2());

    await act(async () => {
      await result.current.signup("a@b.com", "pw", "Name", "patient");
    });

    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Registration failed",
      }),
    );
    expect(toastMock.mock.calls[0][0]).not.toMatchObject({
      title: "Connection problem",
    });
    expect(result.current.error).toContain("already exists");
  });
});
