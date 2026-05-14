/* @vitest-environment jsdom */
/**
 * Frontend PR 7 — create-package page workflow tests.
 *
 *   1. order in `awaiting_payment` → CTA disabled + hint visible
 *   2. order in `paid`             → CTA enabled, submit + redirect
 *   3. backend rejects with `package_already_exists` → mapped page
 *      error rendered, no navigation, no medical leakage
 *
 * Plus the page-level no-leakage check: the create-package screen
 * never renders medication / diagnosis / patient-address / order
 * amount / payment fields.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockGetOrderStatus = vi.fn();
const mockCreatePackage = vi.fn();

vi.mock("@/services/ordersApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/ordersApi")>(
    "@/services/ordersApi",
  );
  return {
    ...actual,
    getOrderStatus: (...a: unknown[]) => mockGetOrderStatus(...a),
  };
});

vi.mock("@/services/packagingApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/packagingApi")
  >("@/services/packagingApi");
  return {
    ...actual,
    createPharmacyPackage: (...a: unknown[]) => mockCreatePackage(...a),
  };
});

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    profile: { id: "user-1", role: "pharmacist" },
    user: { id: "user-1", role: "pharmacist" },
    userRole: "pharmacist",
  }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import CreatePackagePage from "./CreatePackagePage";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

function renderPage(orderId = "order-1") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/pharmacy/orders/${orderId}/package`]}>
        <Routes>
          <Route
            path="/pharmacy/orders/:orderId/package"
            element={<CreatePackagePage />}
          />
          <Route path="/pharmacy/packages/:packageId" element={<div>pkg-page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const FORBIDDEN_LEAKS =
  /diagnosis|medication name|patient address|patient phone|prescription items|official prescription|total amount|amount due|stripe checkout/i;

beforeEach(() => {
  cleanup();
  mockGetOrderStatus.mockReset();
  mockCreatePackage.mockReset();
});

describe("CreatePackagePage", () => {
  it("disables the CTA and shows a hint when order is not paid", async () => {
    mockGetOrderStatus.mockResolvedValue({
      orderId: "order-1",
      status: "awaiting_payment",
      timeline: [],
    });
    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId("order-status-readback").textContent ?? "")
        .toContain("awaiting_payment");
    });
    expect(screen.getByTestId("not-paid-hint")).toBeTruthy();
    const submit = screen.getByTestId("create-package-submit");
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    expect(document.body.textContent ?? "").not.toMatch(FORBIDDEN_LEAKS);
  });

  it("creates the package + navigates to /pharmacy/packages/:id on success", async () => {
    mockGetOrderStatus.mockResolvedValue({
      orderId: "order-1",
      status: "paid",
      timeline: [],
    });
    mockCreatePackage.mockResolvedValue({
      id: "pkg-99",
      orderId: "order-1",
      pharmacyTenantId: "pharm-1",
      packageReference: "MED-099",
      status: "created",
    });

    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId("order-status-readback").textContent ?? "")
        .toContain("paid");
    });
    fireEvent.change(screen.getByTestId("recipient-name"), {
      target: { value: "Jane" },
    });
    fireEvent.click(screen.getByTestId("create-package-submit"));

    await waitFor(() => {
      expect(screen.getByText("pkg-page")).toBeTruthy();
    });
    expect(mockCreatePackage).toHaveBeenCalledWith("order-1", {
      temperatureRequirement: "ambient",
      recipientName: "Jane",
    });
  });

  it("renders the mapped error for `package_already_exists` and stays on page", async () => {
    mockGetOrderStatus.mockResolvedValue({
      orderId: "order-1",
      status: "paid",
      timeline: [],
    });
    mockCreatePackage.mockRejectedValue(
      new PrescriptionsApiError(
        409,
        "package_already_exists",
        "Already exists.",
      ),
    );

    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId("create-package-submit")).toBeTruthy();
    });
    fireEvent.click(screen.getByTestId("create-package-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("create-package-error").textContent ?? "")
        .toMatch(/already exists/i);
    });
    // Did NOT navigate
    expect(screen.queryByText("pkg-page")).toBeNull();
    expect(document.body.textContent ?? "").not.toMatch(FORBIDDEN_LEAKS);
  });
});
