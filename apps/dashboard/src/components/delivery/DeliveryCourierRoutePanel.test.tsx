/* @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DeliveryCourierRoutePanel } from "./DeliveryCourierRoutePanel";
import type { DeliveryRouteEstimateView } from "@/services/deliveryApi";

const estimate: DeliveryRouteEstimateView = {
  deliveryId: "d1",
  estimatedDistanceMeters: 5000,
  estimatedDurationSeconds: 1080,
  estimatedArrivalAt: new Date(Date.now() + 18 * 60_000).toISOString(),
  etaConfidence: "estimated",
  etaStatus: "on_track",
  routingProvider: "mock",
  routePolyline: null,
  computedAt: new Date().toISOString(),
  etaLabel: "Courier arriving in approximately 18 minutes",
  remainingDistanceMeters: 4200,
  remainingDurationSeconds: 900,
  navigation: {
    googleMapsUrl: "https://www.google.com/maps/dir/?api=1&destination=49.6,6.1",
    wazeUrl: "https://waze.com/ul?ll=49.6,6.1&navigate=yes",
    destination: { latitude: 49.6, longitude: 6.1 },
  },
};

describe("DeliveryCourierRoutePanel", () => {
  it("renders ETA and navigation links", () => {
    render(<DeliveryCourierRoutePanel routeEstimate={estimate} />);
    expect(screen.getByText(/approximately 18 minutes/i)).toBeInTheDocument();
    expect(screen.getByTestId("open-google-maps")).toHaveAttribute(
      "href",
      estimate.navigation!.googleMapsUrl,
    );
    expect(screen.getByTestId("open-waze")).toHaveAttribute(
      "href",
      estimate.navigation!.wazeUrl,
    );
  });

  it("renders unavailable state", () => {
    render(<DeliveryCourierRoutePanel routeEstimate={null} />);
    expect(screen.getByText(/ETA not available yet/i)).toBeInTheDocument();
  });
});
