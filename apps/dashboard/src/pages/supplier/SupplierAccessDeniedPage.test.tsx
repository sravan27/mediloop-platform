/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import SupplierAccessDeniedPage from "./SupplierAccessDeniedPage";

vi.mock("@/lib/websiteHomeUrl", () => ({
  getWebsiteHomeUrl: () => "http://localhost:3001/",
}));

describe("SupplierAccessDeniedPage", () => {
  it("uses shared access-denied layout with supplier copy and website-only CTAs", () => {
    render(<SupplierAccessDeniedPage />);
    expect(screen.getByTestId("supplier-access-denied")).toBeTruthy();
    expect(screen.getByText(/Supplier access not active/i)).toBeTruthy();
    expect(
      screen.getByText(/not linked to an approved supplier workspace/i),
    ).toBeTruthy();

    const applyLink = screen.getByRole("link", {
      name: /Apply to become a supplier/i,
    });
    expect(applyLink.getAttribute("href")).toBe(
      "http://localhost:3001/#/become-partner/apply",
    );

    const homeLink = screen.getByRole("link", { name: /Back to home/i });
    expect(homeLink.getAttribute("href")).toBe("http://localhost:3001/");

    expect(screen.getByText(/Your security and privacy/i)).toBeTruthy();

    const links = screen.getAllByRole("link");
    for (const link of links) {
      const href = link.getAttribute("href") ?? "";
      expect(href).not.toMatch(/\/doctor\//);
      expect(href).not.toMatch(/\/dashboard/);
    }
  });
});
