/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockGet = vi.fn();

vi.mock("@/services/patientDeliveryApi", () => ({
  getPatientDeliveryTracking: (...a: unknown[]) => mockGet(...a),
}));

vi.mock("@/components/delivery/DeliveryTrackingMap", () => ({
  DeliveryTrackingMap: ({
    emptyLabel,
  }: {
    emptyLabel?: string;
  }) => (
    <div data-testid="delivery-tracking-map-empty">{emptyLabel}</div>
  ),
}));

import { PatientDeliveryTrackingPageInner } from "./PatientDeliveryTrackingPage";

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/patient/deliveries/d1/tracking"]}>
        <Routes>
          <Route
            path="/patient/deliveries/:deliveryId/tracking"
            element={<PatientDeliveryTrackingPageInner />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PatientDeliveryTrackingPage", () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  it("shows not started message when no location", async () => {
    mockGet.mockResolvedValue({
      deliveryId: "d1",
      orderId: "o1",
      deliveryStatus: "in_transit",
      packageStatus: "picked_up",
      trackingActive: true,
      trackingStoppedReason: "not_started",
      lastLocation: null,
      courierLabel: "Jean",
      eta: {
        etaConfidence: "unavailable",
        etaStatus: "unavailable",
        estimatedArrivalAt: null,
        etaLabel: "ETA not available yet",
        remainingDurationSeconds: null,
      },
      pharmacyPickupLabel: "Pharmacy",
      deliveryAreaLabel: "City",
    });
    renderPage();
    await waitFor(() => {
      expect(screen.getByTestId("delivery-tracking-map-empty")).toBeTruthy();
    });
  });
});
