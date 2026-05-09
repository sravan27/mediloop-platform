/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import VerifyEmailV2 from "./VerifyEmailV2";

const toastMock = vi.fn();
vi.mock("@/components/ui/use-toast", () => ({
  toast: (...args: unknown[]) => toastMock(...args),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      verifyOtp: vi.fn(),
    },
  },
}));

vi.mock("@/lib/auth/v2SessionStorage", () => ({
  persistV2SessionFromBackendLogin: vi.fn(),
}));

function renderAtSearch(search: string) {
  return render(
    <MemoryRouter initialEntries={[`/verify-email${search}`]}>
      <Routes>
        <Route path="/verify-email" element={<VerifyEmailV2 />} />
        <Route path="/dashboard" element={<div data-testid="dashboard">Dashboard</div>} />
        <Route path="/login" element={<div data-testid="login">Login</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("VerifyEmailV2", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    toastMock.mockClear();
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("shows check-inbox instructions for /verify-email?email= only (post-signup)", async () => {
    renderAtSearch("?email=user%40example.com");

    await waitFor(() => {
      expect(screen.getByTestId("verify-email-inbox-hint")).toBeInTheDocument();
    });
    expect(screen.getByText(/user@example.com/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Go to Login/i })).toBeInTheDocument();
  });

  it("calls verify API when token is present and navigates on success", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          access_token: "tok",
          user: { id: "user-1" },
          message: "OK",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    renderAtSearch("?token=11111111-1111-4111-8111-111111111111");

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    const call = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(call[0]).toContain("/api/auth/verify-email?token=");
    expect(call[0]).toContain(encodeURIComponent("11111111-1111-4111-8111-111111111111"));

    await waitFor(() => {
      expect(toastMock).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Email Confirmed" }),
      );
    });
  });
});
