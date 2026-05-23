/* @vitest-environment jsdom */
import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DeliveryRouteEstimateCard } from "./DeliveryRouteEstimateCard";
import type { DeliveryRouteEstimateView } from "@/services/deliveryApi";

vi.mock("@/services/deliveryApi", () => ({
  getDeliveryRouteEstimate: vi.fn(),
}));

const cached: DeliveryRouteEstimateView = {
  deliveryId: "d1",
  estimatedDistanceMeters: 8000,
  estimatedDurationSeconds: 1200,
  estimatedArrivalAt: new Date().toISOString(),
  etaConfidence: "estimated",
  etaStatus: "at_risk",
  routingProvider: "mock",
  routePolyline: null,
  computedAt: new Date().toISOString(),
  etaLabel: "Courier arriving in approximately 20 minutes",
  remainingDistanceMeters: 7000,
  remainingDurationSeconds: 1100,
  navigation: null,
};

function wrap(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
}

describe("DeliveryRouteEstimateCard", () => {
  it("renders dispatcher ETA card from cache", () => {
    render(
      wrap(
        <DeliveryRouteEstimateCard
          deliveryId="d1"
          cached={cached}
          slaPromisedBy={new Date().toISOString()}
        />,
      ),
    );
    expect(screen.getByTestId("delivery-route-estimate-card")).toBeInTheDocument();
    expect(screen.getByText(/approximately 20 minutes/i)).toBeInTheDocument();
    expect(screen.getByText(/at risk/i)).toBeInTheDocument();
  });

  it("renders unavailable state", () => {
    render(
      wrap(
        <DeliveryRouteEstimateCard
          deliveryId="d1"
          cached={null}
          slaPromisedBy={null}
        />,
      ),
    );
    expect(screen.getByTestId("route-eta-unavailable")).toBeInTheDocument();
  });
});
