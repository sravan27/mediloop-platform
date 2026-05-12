/* @vitest-environment jsdom */
/**
 * Slice 8 regression tests for the account-deletion dialog.
 *
 * Pre-Slice 8 the SUT chained four Supabase calls, including
 * `supabase.auth.admin.deleteUser` (which would never have worked from the
 * browser anyway — needs the service-role key). Slice 8 collapses everything
 * to a single `authClientV2.deleteAccount()` call against Neon.
 *
 * What we assert:
 *   1. Confirming the dialog calls `authClientV2.deleteAccount` exactly once,
 *      shows a success toast, and navigates home.
 *   2. A backend rejection bubbles a destructive toast and does NOT navigate.
 *   3. The dialog cancel button never reaches the API.
 */
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";
import { render, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { deleteAccountMock, toastMock, navigateMock } = vi.hoisted(() => ({
  deleteAccountMock: vi.fn(),
  toastMock: vi.fn(),
  navigateMock: vi.fn(),
}));

vi.mock("@/lib/authClientV2", () => ({
  authClientV2: {
    deleteAccount: (...args: unknown[]) => deleteAccountMock(...args),
  },
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: (...args: unknown[]) => toastMock(...args),
  useToast: () => ({ toast: toastMock, toasts: [], dismiss: () => {} }),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

import AccountDeletion from "./AccountDeletion";

function renderDialog() {
  return render(
    <MemoryRouter>
      <AccountDeletion />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  deleteAccountMock.mockReset();
  toastMock.mockReset();
  navigateMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("AccountDeletion — Slice 8 (Supabase → Neon)", () => {
  it("calls authClientV2.deleteAccount and navigates home on success", async () => {
    deleteAccountMock.mockResolvedValueOnce({
      success: true,
      message: "Account deleted",
    });

    const { getByRole, findByRole } = renderDialog();

    fireEvent.click(getByRole("button", { name: /delete account/i }));
    const confirm = await findByRole("button", { name: /^delete account$/i });
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(deleteAccountMock).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/", { replace: true });
    });

    const successToast = toastMock.mock.calls.find(
      (c) => (c[0] as { title?: string }).title?.match(/deleted/i),
    );
    expect(successToast).toBeTruthy();
  });

  it("surfaces backend rejection via destructive toast and does not navigate", async () => {
    deleteAccountMock.mockRejectedValueOnce(new Error("Server unavailable"));

    const { getByRole, findByRole } = renderDialog();

    fireEvent.click(getByRole("button", { name: /delete account/i }));
    const confirm = await findByRole("button", { name: /^delete account$/i });
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(deleteAccountMock).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      const errorToast = toastMock.mock.calls.find(
        (c) => (c[0] as { variant?: string }).variant === "destructive",
      );
      expect(errorToast).toBeTruthy();
      expect(
        (errorToast?.[0] as { description?: string }).description,
      ).toMatch(/server unavailable/i);
    });

    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("cancelling the confirmation dialog never hits the API", async () => {
    const { getByRole, findByRole } = renderDialog();

    fireEvent.click(getByRole("button", { name: /delete account/i }));
    const cancel = await findByRole("button", { name: /cancel/i });
    fireEvent.click(cancel);

    expect(deleteAccountMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });
});
