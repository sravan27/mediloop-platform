/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import ProtectedRoute from "./ProtectedRoute";

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    profile: { role: "doctor" },
  }),
}));

vi.mock("@/hooks/auth/useWorkspaceContext", () => ({
  useWorkspaceContext: () => ({
    memberships: [],
    isReady: true,
  }),
}));

vi.mock("@/hooks/auth/useEffectiveWorkspaceRole", () => ({
  useEffectiveWorkspaceRole: () => ({ role: "doctor" }),
}));

describe("ProtectedRoute optional allowedRoles", () => {
  it("allows authenticated users when allowedRoles is omitted", () => {
    render(
      <MemoryRouter initialEntries={["/prescriptions/abc/edit"]}>
        <Routes>
          <Route
            path="/prescriptions/:id/edit"
            element={
              <ProtectedRoute>
                <div data-testid="editor">ok</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId("editor")).toBeTruthy();
  });
});
