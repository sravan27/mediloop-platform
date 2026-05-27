/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SupplierAccessDeniedPage from "./SupplierAccessDeniedPage";

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({
    profile: { role: "doctor", dashboard_route: null },
  }),
}));

describe("SupplierAccessDeniedPage", () => {
  it("renders supplier access denied messaging and CTAs", () => {
    render(
      <MemoryRouter>
        <SupplierAccessDeniedPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("supplier-access-denied")).toBeTruthy();
    expect(screen.getByText(/Supplier access not active/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Apply to become a supplier/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Return to dashboard/i })).toBeTruthy();
  });
});
