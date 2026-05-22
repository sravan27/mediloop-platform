/* @vitest-environment jsdom */
/**
 * Frontend PR 6 — preparation page workflow.
 *
 *   1. inbox.status === "accepted" → shows the Start preparation CTA
 *      and no assemble form / no payment CTA / no QR copy.
 *   2. start-preparation success refetches and surfaces the snapshot
 *      with the assemble basket form (single primary action again).
 *   3. inbox.status === "preparing" + existing draft order →
 *      "Request payment" CTA visible.
 *   4. lock-for-payment success replaces the request-payment card with
 *      a locked-state card showing the session status, never the
 *      Stripe checkout URL.
 *   5. lock-for-payment failure (`missing_price`) renders the mapped
 *      error inside the request-payment modal.
 *   6. The full DOM never contains any QR / delivery / package /
 *      Stripe-URL copy across all of the above.
 */
import React from "react";
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import type {
  ApiAssembledOrderSummary,
  ApiPaymentSessionSummary,
  ApiPharmacyInboxItem,
  ApiPreparationSummary,
} from "@/services/pharmacyApi";

// ---- mocks ----

const mockGetInboxRow = vi.fn();
const mockGetPrep = vi.fn();
const mockGetOrder = vi.fn();
const mockStart = vi.fn();
const mockAssemble = vi.fn();
const mockLock = vi.fn();

vi.mock("@/services/pharmacyApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/pharmacyApi")
  >("@/services/pharmacyApi");
  return {
    ...actual,
    getPharmacyInboxRow: (...a: unknown[]) => mockGetInboxRow(...a),
    getPreparationSnapshot: (...a: unknown[]) => mockGetPrep(...a),
    getPharmacyAssembledOrder: (...a: unknown[]) => mockGetOrder(...a),
    startPharmacyPreparation: (...a: unknown[]) => mockStart(...a),
    assemblePharmacyOrder: (...a: unknown[]) => mockAssemble(...a),
    lockOrderForPayment: (...a: unknown[]) => mockLock(...a),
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

// Import after mocks so the page picks up the mocked module references.
import PharmacyPreparationPage from "./PharmacyPreparationPage";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

// ---- fixtures ----

function fakeInbox(
  overrides: Partial<ApiPharmacyInboxItem> = {},
): ApiPharmacyInboxItem {
  return {
    id: "inb-1",
    prescriptionId: "rx-1",
    pharmacyTenantId: "pharm-1",
    sentByUserId: "user-1",
    routedByMembershipId: null,
    patientId: "pat-1",
    status: "accepted",
    createdAt: "2026-05-13T10:00:00Z",
    viewedAt: null,
    acceptedAt: "2026-05-13T11:00:00Z",
    acceptedByMembershipId: "m-1",
    rejectedAt: null,
    rejectedByMembershipId: null,
    rejectionReason: null,
    preparationStartedAt: null,
    preparationStartedByMembershipId: null,
    refillRequestId: null,
    updatedAt: "2026-05-13T11:00:00Z",
    ...overrides,
  };
}

function fakeSnapshot(
  inbox: ApiPharmacyInboxItem = fakeInbox({ status: "preparing" }),
): ApiPreparationSummary {
  return {
    inbox,
    prescription: {
      id: "rx-1",
      patientId: "pat-1",
      professionalTenantId: "doc-1",
      countryCode: "FR",
      prescriberType: "doctor",
      prescriptionType: "regular",
      signedAt: "2026-05-13T09:00:00Z",
      status: "sent_to_pharmacy",
    },
    preparationStartedAt: "2026-05-13T11:30:00Z",
    preparationStartedByMembershipId: "m-1",
    items: [
      {
        prescriptionItemId: "it-1",
        medicationCode: "AMX-500",
        medicationCodeSystem: "atc",
        medicationName: "Amoxicillin 500 mg",
        prescribedQuantity: 14,
        dosageSummary: "1 capsule · 3× daily · 7 days",
        primaryTag: "in_stock",
        tags: ["in_stock"],
        hasGenericAlternative: false,
        hasPendingSupplierOrder: false,
        stockMatchSource: "medication_catalog",
        batchExpired: false,
        exactStock: {
          stockItemId: "stk-1",
          quantityAvailable: 100,
          reorderThreshold: 5,
          expiryDate: null,
          unitCost: 1,
          salePrice: 2.5,
          reimbursementRate: 0.65,
        },
        genericAlternatives: [],
        expectedRestockDate: null,
      },
    ],
    overallStatus: "ready_to_assemble",
  };
}

function fakeOrder(
  overrides: Partial<ApiAssembledOrderSummary["order"]> = {},
): ApiAssembledOrderSummary {
  return {
    order: {
      id: "ord-1",
      pharmacyTenantId: "pharm-1",
      patientId: "pat-1",
      prescriptionId: "rx-1",
      inboxId: "inb-1",
      status: "draft",
      patientDueAmount: 35,
      currencyCode: "EUR",
      partialOrderReason: null,
      createdAt: "2026-05-13T11:35:00Z",
      updatedAt: "2026-05-13T11:35:00Z",
      assembledAt: "2026-05-13T11:35:00Z",
      lockedForPaymentAt: null,
      paidAt: null,
      cancelledAt: null,
      cancellationReason: null,
      ...overrides,
    },
    items: [],
    kindCounts: { exact: 1, generic: 0, unavailable: 0, deferred: 0 },
    patientChoiceCounts: {
      accepted_generic: 0,
      refused_generic: 0,
      wants_later_delivery: 0,
      transfer_remaining_to_other_pharmacy: 0,
    },
  };
}

function fakePaymentSession(): ApiPaymentSessionSummary {
  return {
    orderId: "ord-1",
    paymentRecordId: "pay-1",
    provider: "stripe",
    status: "open",
    amount: 35,
    currencyCode: "EUR",
    // This URL MUST NOT appear in rendered DOM. The test asserts it.
    checkoutUrl: "https://checkout.example/CANARY-DO-NOT-LEAK",
    expiresAt: "2026-05-14T11:35:00Z",
    createdAt: "2026-05-13T11:35:00Z",
  };
}

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/pharmacy/prescriptions/inb-1/preparation"]}>
        <Routes>
          <Route
            path="/pharmacy/prescriptions/:inboxId/preparation"
            element={<PharmacyPreparationPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const FORBIDDEN_GLOBAL =
  /qr code|\bscan\b|\bdelivery\b|\bdeliver\b|tamper.evident|package reference|checkout\.example/i;

describe("PharmacyPreparationPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Start preparation when inbox.status === 'accepted'", async () => {
    mockGetInboxRow.mockResolvedValue({ inbox: fakeInbox({ status: "accepted" }) });
    mockGetPrep.mockRejectedValue(
      new PrescriptionsApiError(
        409,
        "invalid_inbox_status",
        "not preparing yet",
      ),
    );
    mockGetOrder.mockResolvedValue(null);

    renderPage();

    await waitFor(() => {
      expect(
        screen.getByTestId("start-preparation-confirm"),
      ).toBeInTheDocument();
    });
    expect(screen.queryByTestId("assemble-basket-form")).toBeNull();
    expect(screen.queryByTestId("open-request-payment")).toBeNull();
    expect(FORBIDDEN_GLOBAL.test(document.body.textContent ?? "")).toBe(false);
  });

  it("start-preparation flips to the snapshot + assemble form", async () => {
    mockGetInboxRow
      .mockResolvedValueOnce({ inbox: fakeInbox({ status: "accepted" }) })
      .mockResolvedValueOnce({ inbox: fakeInbox({ status: "preparing" }) });
    const snap = fakeSnapshot();
    mockStart.mockResolvedValueOnce(snap);
    mockGetPrep.mockResolvedValue(snap);
    mockGetOrder.mockResolvedValue(null);

    const user = userEvent.setup();
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByTestId("start-preparation-confirm"),
      ).toBeInTheDocument()
    );

    await user.click(screen.getByTestId("start-preparation-confirm"));

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalledWith("inb-1");
      expect(
        screen.getByTestId("assemble-basket-form"),
      ).toBeInTheDocument();
    });
  });

  it("with a draft order, exposes the Request payment CTA", async () => {
    mockGetInboxRow.mockResolvedValue({ inbox: fakeInbox({ status: "preparing" }) });
    mockGetPrep.mockResolvedValue(fakeSnapshot());
    mockGetOrder.mockResolvedValue(fakeOrder());

    renderPage();

    await waitFor(() => {
      expect(
        screen.getByTestId("open-request-payment"),
      ).toBeInTheDocument();
    });
    expect(screen.queryByTestId("locked-order-status")).toBeNull();
  });

  it("lock-for-payment success swaps Request payment for the locked-state card without leaking the Stripe URL", async () => {
    mockGetInboxRow.mockResolvedValue({ inbox: fakeInbox({ status: "preparing" }) });
    mockGetPrep.mockResolvedValue(fakeSnapshot());
    // First call returns a draft order; after lock returns the
    // awaiting_payment version.
    mockGetOrder
      .mockResolvedValueOnce(fakeOrder())
      .mockResolvedValue(fakeOrder({ status: "awaiting_payment", lockedForPaymentAt: "2026-05-13T11:36:00Z" }));
    mockLock.mockResolvedValueOnce(fakePaymentSession());

    const user = userEvent.setup();
    renderPage();

    await waitFor(() =>
      expect(
        screen.getByTestId("open-request-payment"),
      ).toBeInTheDocument()
    );
    await user.click(screen.getByTestId("open-request-payment"));
    await user.click(screen.getByTestId("request-payment-confirm"));

    await waitFor(() => {
      expect(mockLock).toHaveBeenCalledWith("inb-1");
      expect(
        screen.getByTestId("payment-session-status"),
      ).toBeInTheDocument();
    });
    // The Stripe checkout URL is part of the wire payload but MUST
    // NOT be rendered to the pharmacist UI.
    expect(document.body.innerHTML).not.toContain(
      "checkout.example/CANARY-DO-NOT-LEAK",
    );
    expect(FORBIDDEN_GLOBAL.test(document.body.textContent ?? "")).toBe(false);
  });

  it("lock-for-payment failure surfaces the mapped error inside the modal", async () => {
    mockGetInboxRow.mockResolvedValue({ inbox: fakeInbox({ status: "preparing" }) });
    mockGetPrep.mockResolvedValue(fakeSnapshot());
    mockGetOrder.mockResolvedValue(fakeOrder());
    mockLock.mockRejectedValueOnce(
      new PrescriptionsApiError(
        409,
        "missing_price",
        "At least one line has no unit price.",
      ),
    );

    const user = userEvent.setup();
    renderPage();
    await waitFor(() =>
      expect(
        screen.getByTestId("open-request-payment"),
      ).toBeInTheDocument()
    );
    await user.click(screen.getByTestId("open-request-payment"));
    await user.click(screen.getByTestId("request-payment-confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("request-payment-error")).toHaveTextContent(
        /price/i,
      )
    );
  });

  it("renders refill badge, dosage, and stock source on preparing snapshot", async () => {
    mockGetInboxRow.mockResolvedValue({
      inbox: fakeInbox({
        status: "preparing",
        refillRequestId: "refill-9",
      }),
    });
    mockGetPrep.mockResolvedValue(
      fakeSnapshot(
        fakeInbox({ status: "preparing", refillRequestId: "refill-9" }),
      ),
    );
    mockGetOrder.mockResolvedValue(null);

    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId("pharmacy-order-kind-refill")).toBeInTheDocument();
      expect(screen.getByText(/1 capsule · 3× daily · 7 days/)).toBeInTheDocument();
      expect(
        screen.getByTestId("pharmacy-stock-source-medication_catalog"),
      ).toBeInTheDocument();
      expect(screen.getByTestId("pharmacy-next-action")).toBeInTheDocument();
    });
  });

  it("blocks rendering when inbox.status is outside the prep window", async () => {
    mockGetInboxRow.mockResolvedValue({ inbox: fakeInbox({ status: "received" }) });
    mockGetPrep.mockResolvedValue(fakeSnapshot());
    mockGetOrder.mockResolvedValue(null);

    renderPage();
    await waitFor(() =>
      expect(
        screen.getByText(/preparation isn't available/i),
      ).toBeInTheDocument()
    );
    expect(screen.queryByTestId("start-preparation-confirm")).toBeNull();
    expect(screen.queryByTestId("assemble-basket-form")).toBeNull();
    expect(screen.queryByTestId("open-request-payment")).toBeNull();
  });
});
