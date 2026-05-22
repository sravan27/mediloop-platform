/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import ProtectedRoute from "./ProtectedRoute";

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    profile: { role: "pharmacist" },
  }),
}));

vi.mock("@/utils/auth/getDashboardRouteByRole", () => ({
  getDashboardRouteByRole: () => "/dashboard",
}));

describe("ProtectedRoute delivery RBAC", () => {
  it("redirects non-delivery roles away from delivery portal routes", () => {
    render(
      <MemoryRouter initialEntries={["/delivery/orders"]}>
        <Routes>
          <Route
            path="/delivery/orders"
            element={
              <ProtectedRoute
                allowedRoles={[
                  "delivery_admin",
                  "delivery_dispatcher",
                  "delivery_courier",
                ]}
              >
                <div data-testid="delivery-secret">ok</div>
              </ProtectedRoute>
            }
          />
          <Route path="/dashboard" element={<div data-testid="fallback" />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByTestId("delivery-secret")).toBeNull();
    expect(screen.getByTestId("fallback")).toBeTruthy();
  });
});
