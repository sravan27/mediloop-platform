/* @vitest-environment jsdom */
/**
 * Delivery queue — privacy + RBAC smoke tests.
 */

import { describe, expect, it, vi, beforeEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";

const mockListDeliveryOrders = vi.fn();

vi.mock("@/services/deliveryApi", () => ({
  listDeliveryOrders: (...args: unknown[]) => mockListDeliveryOrders(...args),
}));

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({
    userRole: "delivery_courier",
    isAuthenticated: true,
    isLoading: false,
  }),
}));

import DeliveryOrdersListPage from "./DeliveryOrdersListPage";

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/delivery/orders"]}>
        <DeliveryOrdersListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("DeliveryOrdersListPage", () => {
  beforeEach(() => {
    mockListDeliveryOrders.mockReset();
  });

  it("renders queue without medication or prescription fields", async () => {
    mockListDeliveryOrders.mockResolvedValue({
      items: [
        {
          deliveryId: "d-1",
          packageReference: "PKG-001",
          packageStatus: "sealed",
          deliveryStatus: "pending_assignment",
          logistics: {
            pharmacyPickupLabel: "Pharmacy Alpha",
            deliveryAreaLabel: "Luxembourg",
            deliveryAddressLine: "1 Rue Test",
            deliveryContactPhone: null,
            deliveryInstructions: "Ring bell",
          },
          scan: {
            qrRequiredForPickup: true,
            qrRequiredForDeliver: false,
            tokenExpired: false,
            hasActiveToken: true,
          },
          assignedToProvider: false,
          createdAt: "2026-05-19T10:00:00.000Z",
          updatedAt: "2026-05-19T10:00:00.000Z",
          pickedUpAt: null,
          deliveredAt: null,
          failedAt: null,
        },
      ],
    });

    renderPage();

    expect(await screen.findByTestId("delivery-orders-page")).toBeTruthy();
    expect(await screen.findByText("PKG-001")).toBeTruthy();
    expect(screen.getByText("Pharmacy Alpha")).toBeTruthy();

    const dom = document.body.textContent ?? "";
    expect(dom.toLowerCase()).not.toContain("medication");
    expect(dom.toLowerCase()).not.toContain("prescription");
    expect(dom.toLowerCase()).not.toContain("diagnosis");
  });
});
