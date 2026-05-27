/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";

const mockUseAuth = vi.fn();

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@/hooks/auth/useWorkspaceContext", () => ({
  useWorkspaceContext: () => ({
    memberships: [],
    isReady: true,
  }),
}));

vi.mock("@/hooks/auth/useEffectiveWorkspaceRole", () => ({
  useEffectiveWorkspaceRole: () => ({ role: null }),
}));

function LoginProbe() {
  const location = useLocation();
  return (
    <div
      data-testid="login-page"
      data-search={location.search}
      data-pathname={location.pathname}
    />
  );
}

function renderProtected(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/supplier/orders"
          element={
            <ProtectedRoute allowedRoles={["supplier_admin", "supplier_staff"]}>
              <div data-testid="protected-content">Secret</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<LoginProbe />} />
        <Route
          path="/supplier/access-denied"
          element={<div data-testid="supplier-denied">Denied</div>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProtectedRoute", () => {
  it("redirects unauthenticated users to login with returnTo", () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      profile: null,
    });

    renderProtected("/supplier/orders");

    const login = screen.getByTestId("login-page");
    expect(login.getAttribute("data-pathname")).toBe("/login");
    expect(login.getAttribute("data-search")).toBe(
      "?intent=supplier&returnTo=%2Fsupplier%2Forders",
    );
    expect(screen.queryByTestId("protected-content")).toBeNull();
  });

  it("redirects authenticated doctor without supplier membership to access denied", () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      profile: { role: "doctor" },
    });

    renderProtected("/supplier/orders");

    expect(screen.getByTestId("supplier-denied")).toBeTruthy();
    expect(screen.queryByTestId("protected-content")).toBeNull();
  });
});

