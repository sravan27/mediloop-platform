/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockList = vi.fn();
const mockGet = vi.fn();
const mockAccept = vi.fn();
const mockReject = vi.fn();

vi.mock("@/services/pharmacyApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/pharmacyApi")>(
    "@/services/pharmacyApi",
  );
  return {
    ...actual,
    listPharmacyTransferRequests: (...args: unknown[]) => mockList(...args),
    getPharmacyTransferRequest: (...args: unknown[]) => mockGet(...args),
    acceptPharmacyTransferRequest: (...args: unknown[]) => mockAccept(...args),
    rejectPharmacyTransferRequest: (...args: unknown[]) => mockReject(...args),
  };
});

import PharmacyTransferRequestsPage from "./PharmacyTransferRequestsPage";

const TRANSFER_ID = "88888888-8888-4888-8888-888888888888";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/pharmacy/transfer-requests"]}>
        <PharmacyTransferRequestsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PharmacyTransferRequestsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockList.mockResolvedValue([
      {
        id: TRANSFER_ID,
        shortageNotificationId: "notif-1",
        prescriptionId: "rx-1",
        sourcePharmacyTenantId: "src-pharm",
        targetPharmacyTenantId: "target-pharm",
        status: "sent_to_target_pharmacy",
        transferScope: "remaining_items_only",
        matchType: "all_items_available",
        distanceKm: 2.1,
        targetInboxId: null,
        sentToTargetAt: "2026-05-28T10:00:00.000Z",
        targetResponseAt: null,
      },
    ]);
    mockGet.mockResolvedValue({
      transferRequest: {
        id: TRANSFER_ID,
        shortageNotificationId: "notif-1",
        prescriptionId: "rx-1",
        sourcePharmacyTenantId: "src-pharm",
        targetPharmacyTenantId: "target-pharm",
        status: "sent_to_target_pharmacy",
        transferScope: "remaining_items_only",
        matchType: "all_items_available",
        distanceKm: 2.1,
        targetInboxId: null,
        sentToTargetAt: "2026-05-28T10:00:00.000Z",
        targetResponseAt: null,
      },
      patientDisplayName: "Jane Patient",
      transferredItems: [
        {
          prescriptionItemId: "item-1",
          medicationName: "Ibuprofen 400mg",
          estimatedAvailability: "in_stock",
        },
      ],
    });
    mockAccept.mockResolvedValue({
      id: TRANSFER_ID,
      status: "accepted_by_target_pharmacy",
    });
    mockReject.mockResolvedValue({
      id: TRANSFER_ID,
      status: "rejected_by_target_pharmacy",
    });
  });

  it("lists transfer requests and accepts from detail", async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId("pharmacy-transfer-requests-page")).toBeTruthy();
    });
    expect(screen.getByText(/remaining items transfer/i)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Review" }));

    await waitFor(() => {
      expect(screen.getByTestId("transfer-request-detail")).toBeTruthy();
      expect(screen.getByText("Ibuprofen 400mg")).toBeTruthy();
    });

    await user.click(screen.getByTestId("accept-transfer-button"));

    await waitFor(() => {
      expect(mockAccept).toHaveBeenCalledWith(TRANSFER_ID);
    });
  });
});
