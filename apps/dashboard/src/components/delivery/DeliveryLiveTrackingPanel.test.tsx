/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const mockStart = vi.fn();
const mockStop = vi.fn();

vi.mock("@/hooks/auth/useEffectiveWorkspaceRole", () => ({
  useEffectiveWorkspaceRole: () => ({ role: "delivery_courier" }),
}));

vi.mock("@/hooks/delivery/useDeliveryLiveTracking", () => ({
  useDeliveryLiveTracking: () => ({
    canTrack: true,
    isTracking: false,
    permissionDenied: false,
    lastError: null,
    lastSentAt: null,
    startTracking: mockStart,
    stopTracking: mockStop,
  }),
}));

import { DeliveryLiveTrackingPanel } from "./DeliveryLiveTrackingPanel";
import type { ApiDeliveryOperationalDetail } from "@/services/deliveryApi";

const baseData = {
  deliveryStatus: "in_transit",
  assignment: { assignmentConfirmed: true },
} as ApiDeliveryOperationalDetail;

describe("DeliveryLiveTrackingPanel", () => {
  beforeEach(() => {
    mockStart.mockReset();
    mockStop.mockReset();
  });

  it("start button calls startTracking", () => {
    render(
      <DeliveryLiveTrackingPanel deliveryId="d1" data={baseData} />,
    );
    fireEvent.click(screen.getByTestId("start-live-tracking"));
    expect(mockStart).toHaveBeenCalled();
  });
});
