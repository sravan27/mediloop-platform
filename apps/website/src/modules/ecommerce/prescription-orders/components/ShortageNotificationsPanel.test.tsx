/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ShortageNotificationsPanel } from "./ShortageNotificationsPanel.tsx";

vi.mock("../api/prescriptionOrdersApi.ts", () => ({
  listOrderShortageNotifications: vi.fn(),
  respondToShortageNotification: vi.fn(),
  findNearbyPharmaciesForShortage: vi.fn(),
  selectNearbyPharmacyCandidate: vi.fn(),
  getShortageTransferRequest: vi.fn(),
  confirmShortageTransferRequest: vi.fn(),
}));

import {
  confirmShortageTransferRequest,
  findNearbyPharmaciesForShortage,
  getShortageTransferRequest,
  listOrderShortageNotifications,
  respondToShortageNotification,
  selectNearbyPharmacyCandidate,
} from "../api/prescriptionOrdersApi.ts";

const mockList = vi.mocked(listOrderShortageNotifications);
const mockRespond = vi.mocked(respondToShortageNotification);
const mockFindNearby = vi.mocked(findNearbyPharmaciesForShortage);
const mockSelectCandidate = vi.mocked(selectNearbyPharmacyCandidate);
const mockGetTransfer = vi.mocked(getShortageTransferRequest);
const mockConfirmTransfer = vi.mocked(confirmShortageTransferRequest);

describe("ShortageNotificationsPanel", () => {
  beforeEach(() => {
    mockList.mockReset();
    mockRespond.mockReset();
    mockFindNearby.mockReset();
    mockSelectCandidate.mockReset();
    mockGetTransfer.mockReset();
    mockConfirmTransfer.mockReset();
    mockGetTransfer.mockResolvedValue(null);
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

  it("shows find nearby button after request_other_pharmacy", async () => {
    mockList.mockResolvedValueOnce([
      {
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
      },
    ]);

    render(<ShortageNotificationsPanel orderId="ord-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("find-nearby-pharmacies-button")).toBeTruthy();
    });
  });

  it("groups nearby results and shows disclaimer", async () => {
    mockList.mockResolvedValueOnce([
      {
        id: "notif-3",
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
      },
    ]);
    mockFindNearby.mockResolvedValueOnce({
      notificationId: "notif-3",
      searchRadiusKm: 10,
      anchorLat: 49.6,
      anchorLng: 6.12,
      allItemsAvailable: [
        {
          pharmacyTenantId: "pharm-a",
          pharmacyName: "Alpha Pharmacy",
          distanceKm: 2.1,
          matchType: "all_items_available",
          availableItemCount: 1,
          missingItemCount: 0,
          totalItemCount: 1,
          estimatedAvailability: "in_stock",
          addressSummary: "1 Main St",
          openingStatus: null,
          deliveryAvailable: null,
          selectAction: "select_candidate_intent",
        },
      ],
      partialItemsAvailable: [
        {
          pharmacyTenantId: "pharm-b",
          pharmacyName: "Beta Pharmacy",
          distanceKm: 3.4,
          matchType: "partial_items_available",
          availableItemCount: 1,
          missingItemCount: 1,
          totalItemCount: 2,
          estimatedAvailability: "partial",
          addressSummary: null,
          openingStatus: null,
          deliveryAvailable: null,
          selectAction: "select_candidate_intent",
        },
      ],
      selectedCandidatePharmacyTenantId: null,
    });

    const user = userEvent.setup();
    render(<ShortageNotificationsPanel orderId="ord-1" />);

    await waitFor(() => screen.getByTestId("find-nearby-pharmacies-button"));
    await user.click(screen.getByTestId("find-nearby-pharmacies-button"));

    await waitFor(() => {
      expect(screen.getByTestId("nearby-pharmacy-disclaimer")).toBeTruthy();
      expect(screen.getByTestId("nearby-pharmacy-all-items")).toBeTruthy();
      expect(screen.getByTestId("nearby-pharmacy-partial-items")).toBeTruthy();
    });
  });

  it("handles empty nearby results without crash", async () => {
    mockList.mockResolvedValueOnce([
      {
        id: "notif-4",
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
      },
    ]);
    mockFindNearby.mockResolvedValueOnce({
      notificationId: "notif-4",
      searchRadiusKm: 25,
      anchorLat: 49.6,
      anchorLng: 6.12,
      allItemsAvailable: [],
      partialItemsAvailable: [],
      selectedCandidatePharmacyTenantId: null,
    });

    const user = userEvent.setup();
    render(<ShortageNotificationsPanel orderId="ord-1" />);

    await waitFor(() => screen.getByTestId("find-nearby-pharmacies-button"));
    await user.click(screen.getByTestId("find-nearby-pharmacies-button"));

    await waitFor(() => {
      expect(screen.getByTestId("nearby-pharmacy-empty")).toBeTruthy();
    });
  });

  it("allows patient to select candidate intent", async () => {
    mockList.mockResolvedValueOnce([
      {
        id: "notif-5",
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
      },
    ]);
    mockFindNearby.mockResolvedValueOnce({
      notificationId: "notif-5",
      searchRadiusKm: 10,
      anchorLat: 49.6,
      anchorLng: 6.12,
      allItemsAvailable: [
        {
          pharmacyTenantId: "pharm-a",
          pharmacyName: "Alpha Pharmacy",
          distanceKm: 2.1,
          matchType: "all_items_available",
          availableItemCount: 1,
          missingItemCount: 0,
          totalItemCount: 1,
          estimatedAvailability: "in_stock",
          addressSummary: null,
          openingStatus: null,
          deliveryAvailable: null,
          selectAction: "select_candidate_intent",
        },
      ],
      partialItemsAvailable: [],
      selectedCandidatePharmacyTenantId: null,
    });
    mockSelectCandidate.mockResolvedValueOnce({
      candidatePharmacyTenantId: "pharm-a",
    });

    const user = userEvent.setup();
    render(<ShortageNotificationsPanel orderId="ord-1" />);

    await waitFor(() => screen.getByTestId("find-nearby-pharmacies-button"));
    await user.click(screen.getByTestId("find-nearby-pharmacies-button"));
    await waitFor(() => screen.getByTestId("select-candidate-pharm-a"));
    await user.click(screen.getByTestId("select-candidate-pharm-a"));

    await waitFor(() => {
      expect(mockSelectCandidate).toHaveBeenCalledWith(
        "notif-5",
        "pharm-a",
        expect.any(Object),
      );
      expect(screen.getByText(/Preferred pharmacy saved/)).toBeTruthy();
    });
  });

  it("confirm transfer creates request", async () => {
    mockList.mockResolvedValueOnce([
      {
        id: "notif-6",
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
      },
    ]);
    mockFindNearby.mockResolvedValueOnce({
      notificationId: "notif-6",
      searchRadiusKm: 10,
      anchorLat: 49.6,
      anchorLng: 6.12,
      allItemsAvailable: [
        {
          pharmacyTenantId: "pharm-a",
          pharmacyName: "Alpha Pharmacy",
          distanceKm: 2.1,
          matchType: "all_items_available",
          availableItemCount: 1,
          missingItemCount: 0,
          totalItemCount: 1,
          estimatedAvailability: "in_stock",
          addressSummary: null,
          openingStatus: null,
          deliveryAvailable: null,
          selectAction: "select_candidate_intent",
        },
      ],
      partialItemsAvailable: [],
      selectedCandidatePharmacyTenantId: "pharm-a",
    });
    mockConfirmTransfer.mockResolvedValueOnce({
      id: "transfer-1",
      shortageNotificationId: "notif-6",
      prescriptionId: "rx-1",
      sourcePharmacyTenantId: "src",
      targetPharmacyTenantId: "pharm-a",
      status: "sent_to_target_pharmacy",
      matchType: "all_items_available",
      distanceKm: 2.1,
      targetPharmacyName: "Alpha Pharmacy",
      sourcePharmacyName: "Source",
      remainingItemCount: 1,
      targetRejectionReason: null,
      patientConfirmedAt: new Date().toISOString(),
      sentToTargetAt: new Date().toISOString(),
      targetResponseAt: null,
    });

    const user = userEvent.setup();
    render(<ShortageNotificationsPanel orderId="ord-1" />);

    await waitFor(() => screen.getByTestId("find-nearby-pharmacies-button"));
    await user.click(screen.getByTestId("find-nearby-pharmacies-button"));
    await waitFor(() => screen.getByTestId("confirm-transfer-button"));
    await user.click(screen.getByTestId("confirm-transfer-button"));

    await waitFor(() => {
      expect(mockConfirmTransfer).toHaveBeenCalledWith("notif-6");
      expect(screen.getByTestId("transfer-request-status-notif-6")).toBeTruthy();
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
