/* @vitest-environment jsdom */
/**
 * Slice 7b — `ProfileForm` persists via `PATCH /api/auth/profile` (`patchAppProfile`).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const { toastMock, patchAppProfileMock } = vi.hoisted(() => ({
  toastMock: vi.fn(),
  patchAppProfileMock: vi.fn(),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: (...args: unknown[]) => toastMock(...args),
  useToast: () => ({ toast: toastMock, toasts: [], dismiss: () => {} }),
}));

vi.mock("@/services/profileApi", () => ({
  patchAppProfile: (...args: unknown[]) => patchAppProfileMock(...args),
}));

import { ProfileForm } from "./ProfileForm";

function renderWithQueryClient(node: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

beforeEach(() => {
  toastMock.mockReset();
  patchAppProfileMock.mockReset();
  patchAppProfileMock.mockResolvedValue({
    profile: { id: "u1" },
    permissions: [],
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("ProfileForm — Slice 7b", () => {
  it("calls patchAppProfile with full_name and ISO date on submit", async () => {
    const dob = new Date(1990, 4, 12);
    const expectedIso = `${dob.getFullYear()}-${String(dob.getMonth() + 1).padStart(2, "0")}-${String(dob.getDate()).padStart(2, "0")}`;

    renderWithQueryClient(
      <ProfileForm
        initialData={{
          full_name: "Pat Patient",
          email: "pat@example.com",
          date_of_birth: dob,
        }}
        onCancel={() => {}}
      />,
    );

    fireEvent.submit(
      screen.getByRole("button", { name: /save changes/i }).closest("form")!,
    );

    await waitFor(() => {
      expect(patchAppProfileMock).toHaveBeenCalled();
    });

    expect(patchAppProfileMock).toHaveBeenCalledWith({
      full_name: "Pat Patient",
      date_of_birth: expectedIso,
    });

    await waitFor(() => {
      expect(toastMock).toHaveBeenCalled();
    });
    const successToast = toastMock.mock.calls.find(
      (c) => (c[0] as { title?: string }).title === "Profile updated",
    );
    expect(successToast).toBeTruthy();
  });

  it("still pre-validates 'date of birth required' (no API call)", () => {
    renderWithQueryClient(
      <ProfileForm
        initialData={{
          full_name: "Pat Patient",
          email: "pat@example.com",
          date_of_birth: null,
        }}
        onCancel={() => {}}
      />,
    );

    fireEvent.submit(
      screen.getByRole("button", { name: /save changes/i }).closest("form")!,
    );

    expect(toastMock).toHaveBeenCalled();
    const arg = toastMock.mock.calls[0][0] as { description?: string };
    expect(arg.description).toMatch(/date of birth/i);
    expect(patchAppProfileMock).not.toHaveBeenCalled();
  });
});
