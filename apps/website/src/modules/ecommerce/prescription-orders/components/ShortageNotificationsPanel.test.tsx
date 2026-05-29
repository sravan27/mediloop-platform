/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ShortageNotificationsPanel } from "./ShortageNotificationsPanel.tsx";

vi.mock("../api/prescriptionOrdersApi.ts", () => ({
  listOrderShortageNotifications: vi.fn(),
  respondToShortageNotification: vi.fn(),
}));

import {
  listOrderShortageNotifications,
  respondToShortageNotification,
} from "../api/prescriptionOrdersApi.ts";

const mockList = vi.mocked(listOrderShortageNotifications);
const mockRespond = vi.mocked(respondToShortageNotification);

describe("ShortageNotificationsPanel", () => {
  beforeEach(() => {
    mockList.mockReset();
    mockRespond.mockReset();
  });

  it("renders shortage notification with response buttons", async () => {
    mockList.mockResolvedValueOnce([
      {
        id: "notif-1",
        prescriptionId: "rx-1",
        pharmacyOrderId: "ord-1",
        prescriptionItemId: "item-1",
        status: "sent",
        reason: "under_order",
        pharmacistMessage: "Restock expected next week.",
        expectedRestockDate: "2026-06-15",
        patientChoiceRequested: true,
        patientChoice: null,
        medicationName: "Vitamin D3",
        medicationCode: "3400930000000",
        medicationCodeSystem: "cip13",
      },
    ]);

    render(<ShortageNotificationsPanel orderId="ord-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("shortage-notifications-panel")).toBeTruthy();
    });
    expect(screen.getByText("Vitamin D3")).toBeTruthy();
    expect(screen.getByText(/I can wait/)).toBeTruthy();
  });

  it("shows future note for request_other_pharmacy after respond", async () => {
    mockList.mockResolvedValueOnce([
      {
        id: "notif-2",
        prescriptionId: "rx-1",
        pharmacyOrderId: "ord-1",
        prescriptionItemId: "item-1",
        status: "sent",
        reason: "out_of_stock",
        pharmacistMessage: null,
        expectedRestockDate: null,
        patientChoiceRequested: true,
        patientChoice: null,
        medicationName: "Ibuprofen",
        medicationCode: "x",
        medicationCodeSystem: "internal",
      },
    ]);
    mockRespond.mockResolvedValueOnce({
      id: "notif-2",
      prescriptionId: "rx-1",
      pharmacyOrderId: "ord-1",
      prescriptionItemId: "item-1",
      status: "acknowledged",
      reason: "out_of_stock",
      pharmacistMessage: null,
      expectedRestockDate: null,
      patientChoiceRequested: true,
      patientChoice: "request_other_pharmacy",
      medicationName: "Ibuprofen",
      medicationCode: "x",
      medicationCodeSystem: "internal",
    });

    const user = userEvent.setup();
    render(<ShortageNotificationsPanel orderId="ord-1" />);

    await waitFor(() => screen.getByText("Ibuprofen"));
    await user.click(screen.getByText(/I want another pharmacy option/));

    await waitFor(() => {
      expect(screen.getByTestId("other-pharmacy-future-note")).toBeTruthy();
    });
  });

  it("handles empty notifications without crash", async () => {
    mockList.mockResolvedValueOnce([]);
    render(<ShortageNotificationsPanel orderId="ord-1" />);
    await waitFor(() => {
      expect(screen.getByText(/No pharmacy fulfilment updates/)).toBeTruthy();
    });
  });
});
