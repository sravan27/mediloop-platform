/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import PharmacistNavigation from "./PharmacistNavigation";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({ userRole: "pharmacist" }),
}));

function renderNav(initialPath = "/pharmacy/inventory") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <PharmacistNavigation canViewProducts canViewPrescriptions />
    </MemoryRouter>,
  );
}

describe("PharmacistNavigation", () => {
  beforeEach(() => {
    mockNavigate.mockClear();
  });

  it("renders Operations submenu with B2B routes", () => {
    renderNav();
    expect(screen.getByText("Operations")).toBeTruthy();
    expect(screen.getByText("Inventory")).toBeTruthy();
    expect(screen.getByText("Marketplace products")).toBeTruthy();
    expect(screen.getByText("Reorder Proposals")).toBeTruthy();
    expect(screen.getByText("Find suppliers")).toBeTruthy();
    expect(screen.getByText("Supplier Orders")).toBeTruthy();
    expect(screen.queryByText("Your profile")).toBeNull();
    expect(screen.queryByText(/^Products$/)).toBeNull();
  });

  it("renders Profile collapsible with doctor-aligned sub-items", () => {
    renderNav(
      "/dashboard?view=pharmacy&section=profile&profileTab=personal",
    );
    expect(screen.getByText("Profile")).toBeTruthy();
    expect(screen.getByText("Personal Details")).toBeTruthy();
    expect(screen.getByText("Next of Kin")).toBeTruthy();
    expect(screen.getByText("Stamp & Signature")).toBeTruthy();
  });

  it("does not link to supplier tenant portal routes from pharmacy nav", () => {
    renderNav();
    expect(screen.queryByText("Supplier catalog")).toBeNull();
    expect(screen.queryByText("Supplier portal")).toBeNull();
  });

  it("navigates to inventory on Operations sub-item click", async () => {
    const user = userEvent.setup();
    renderNav("/dashboard?view=pharmacy&section=dashboard");
    await user.click(screen.getByRole("button", { name: /^operations$/i }));
    await user.click(screen.getByText("Inventory"));
    expect(mockNavigate).toHaveBeenCalledWith("/pharmacy/inventory");
  });

  it("navigates to find suppliers on Operations sub-item click", async () => {
    const user = userEvent.setup();
    renderNav("/dashboard?view=pharmacy&section=dashboard");
    await user.click(screen.getByRole("button", { name: /^operations$/i }));
    await user.click(screen.getByText("Find suppliers"));
    expect(mockNavigate).toHaveBeenCalledWith("/pharmacy/find-suppliers");
  });

  it("navigates to marketplace products instead of legacy /products", async () => {
    const user = userEvent.setup();
    renderNav("/dashboard?view=pharmacy&section=dashboard");
    await user.click(screen.getByRole("button", { name: /^operations$/i }));
    await user.click(screen.getByText("Marketplace products"));
    expect(mockNavigate).toHaveBeenCalledWith("/pharmacy/marketplace-products");
  });

  it("navigates to prescription inbox from sidebar", async () => {
    const user = userEvent.setup();
    renderNav("/dashboard?view=pharmacy&section=dashboard");
    await user.click(screen.getByText("Prescription inbox"));
    expect(mockNavigate).toHaveBeenCalledWith("/pharmacy/prescriptions");
  });

  it("navigates to transfer requests from sidebar", async () => {
    const user = userEvent.setup();
    renderNav("/dashboard?view=pharmacy&section=dashboard");
    await user.click(screen.getByText("Transfer requests"));
    expect(mockNavigate).toHaveBeenCalledWith("/pharmacy/transfer-requests");
  });

  it("highlights transfer requests when on /pharmacy/transfer-requests", () => {
    renderNav("/pharmacy/transfer-requests");
    const transferBtn = screen.getByText("Transfer requests").closest("button");
    expect(transferBtn?.className).toMatch(/bg-violet-50|text-violet-700/);
  });

  it("highlights prescription inbox when on /pharmacy/prescriptions", () => {
    renderNav("/pharmacy/prescriptions");
    const inboxBtn = screen.getByText("Prescription inbox").closest("button");
    expect(inboxBtn?.className).toMatch(/bg-violet-50|text-violet-700/);
  });

  it("highlights inventory when on /pharmacy/inventory", () => {
    renderNav("/pharmacy/inventory");
    const inventoryBtn = screen.getByText("Inventory").closest("button");
    expect(inventoryBtn?.className).toMatch(/bg-violet-50|text-violet-700/);
  });

  it("highlights profile tab when on pharmacy profile section", () => {
    renderNav(
      "/dashboard?view=pharmacy&section=profile&profileTab=addresses",
    );
    const addressesBtn = screen.getByText("Addresses").closest("button");
    expect(addressesBtn?.className).toMatch(/bg-violet-50|text-violet-700/);
  });
});
