/* @vitest-environment jsdom */
/**
 * Slice 8 regression tests for the in-app password-change form.
 *
 * Pre-Slice 8, the SUT called:
 *   - `supabase.auth.getUser()`
 *   - `supabase.from('profiles').select('auth_method')`
 *   - `supabase.auth.updateUser({ password })`
 *   - `supabase.rpc('update_auth_method')`
 * After Slice 8 the only network call is `authClientV2.changePassword(...)`.
 *
 * What we assert:
 *   1. Mismatched new + confirm passwords → toast + zero network calls.
 *   2. Identical current + new passwords → toast + zero network calls.
 *   3. Happy path → exactly one `authClientV2.changePassword` call with the
 *      typed credentials, success toast, and a redirect to `/login` (because
 *      the backend revokes all sessions on success).
 *   4. Backend rejection (e.g. wrong current password) bubbles its message
 *      into a destructive toast and stays on the form.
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

const { changePasswordMock, toastMock, navigateMock } = vi.hoisted(() => ({
  changePasswordMock: vi.fn(),
  toastMock: vi.fn(),
  navigateMock: vi.fn(),
}));

vi.mock("@/lib/authClientV2", () => ({
  authClientV2: {
    changePassword: (...args: unknown[]) => changePasswordMock(...args),
  },
}));

vi.mock("@/hooks/use-toast", () => ({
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

import PasswordChange from "./PasswordChange";

function renderForm() {
  return render(
    <MemoryRouter>
      <PasswordChange />
    </MemoryRouter>,
  );
}

function fillForm(
  container: HTMLElement,
  values: { current: string; next: string; confirm: string },
) {
  const current = container.querySelector(
    "#current-password",
  ) as HTMLInputElement;
  const next = container.querySelector("#new-password") as HTMLInputElement;
  const confirm = container.querySelector(
    "#confirm-password",
  ) as HTMLInputElement;
  fireEvent.change(current, { target: { value: values.current } });
  fireEvent.change(next, { target: { value: values.next } });
  fireEvent.change(confirm, { target: { value: values.confirm } });
}

beforeEach(() => {
  changePasswordMock.mockReset();
  toastMock.mockReset();
  navigateMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("PasswordChange — Slice 8 (Supabase → Neon)", () => {
  it("does not call the API when new + confirm don't match", async () => {
    const { container, getByRole } = renderForm();
    fillForm(container, {
      current: "Original123!@#",
      next: "BrandNew456!@#",
      confirm: "BrandNew456!@@", // typo
    });

    fireEvent.click(getByRole("button", { name: /update password/i }));

    await waitFor(() => {
      expect(toastMock).toHaveBeenCalled();
    });
    expect(changePasswordMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
    const firstToast = toastMock.mock.calls[0][0] as { title?: string };
    expect(firstToast.title).toMatch(/don't match/i);
  });

  it("does not call the API when new equals current", async () => {
    const { container, getByRole } = renderForm();
    fillForm(container, {
      current: "Same123!@#",
      next: "Same123!@#",
      confirm: "Same123!@#",
    });

    fireEvent.click(getByRole("button", { name: /update password/i }));

    await waitFor(() => {
      expect(toastMock).toHaveBeenCalled();
    });
    expect(changePasswordMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
    const firstToast = toastMock.mock.calls[0][0] as { title?: string };
    expect(firstToast.title).toMatch(/different password/i);
  });

  it("calls authClientV2.changePassword and redirects to /login on success", async () => {
    changePasswordMock.mockResolvedValueOnce({
      success: true,
      message: "Password updated",
    });

    const { container, getByRole } = renderForm();
    fillForm(container, {
      current: "Original123!@#",
      next: "BrandNew456!@#",
      confirm: "BrandNew456!@#",
    });

    fireEvent.click(getByRole("button", { name: /update password/i }));

    await waitFor(() => {
      expect(changePasswordMock).toHaveBeenCalledTimes(1);
    });
    expect(changePasswordMock).toHaveBeenCalledWith({
      currentPassword: "Original123!@#",
      newPassword: "BrandNew456!@#",
    });

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/login", { replace: true });
    });

    const successToast = toastMock.mock.calls.find(
      (c) => (c[0] as { title?: string }).title?.match(/updated/i),
    );
    expect(successToast).toBeTruthy();
  });

  it("surfaces backend rejection via destructive toast and stays on the form", async () => {
    changePasswordMock.mockRejectedValueOnce(
      new Error("Current password is incorrect"),
    );

    const { container, getByRole } = renderForm();
    fillForm(container, {
      current: "WrongOldOne!@#",
      next: "BrandNew456!@#",
      confirm: "BrandNew456!@#",
    });

    fireEvent.click(getByRole("button", { name: /update password/i }));

    await waitFor(() => {
      expect(changePasswordMock).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      const errorToast = toastMock.mock.calls.find(
        (c) => (c[0] as { variant?: string }).variant === "destructive",
      );
      expect(errorToast).toBeTruthy();
      expect(
        (errorToast?.[0] as { description?: string }).description,
      ).toMatch(/current password is incorrect/i);
    });

    expect(navigateMock).not.toHaveBeenCalled();
  });
});
