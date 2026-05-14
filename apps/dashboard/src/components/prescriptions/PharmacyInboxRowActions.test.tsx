/* @vitest-environment jsdom */
/**
 * Frontend PR 6 — tests for per-row pharmacy inbox actions.
 *
 *   1. received  → Accept + Reject visible, no "Open preparation"
 *   2. accepted  → Open preparation visible, no Accept/Reject
 *   3. preparing → Open preparation visible
 *   4. ready     → Open preparation visible
 *   5. rejected  → no actions, dash placeholder
 *   6. accept success → calls API, fires onMutated, toast success
 *   7. accept error  → toast.error invoked with mapped message
 *   8. reject success → modal closes, onMutated invoked
 *   9. reject error  → page-level error rendered inside the modal
 *  10. no payment / delivery / QR markers anywhere in the row UI
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import type { ApiPharmacyInboxItem } from "@/services/pharmacyApi";

const mockAccept = vi.fn();
const mockReject = vi.fn();

vi.mock("@/services/pharmacyApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/pharmacyApi")
  >("@/services/pharmacyApi");
  return {
    ...actual,
    acceptPharmacyInbox: (...a: unknown[]) => mockAccept(...a),
    rejectPharmacyInbox: (...a: unknown[]) => mockReject(...a),
  };
});

const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock("sonner", () => ({
  toast: {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
  },
}));

import { PharmacyInboxRowActions } from "./PharmacyInboxRowActions";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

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
    status: "received",
    createdAt: "2026-05-13T10:00:00Z",
    viewedAt: null,
    acceptedAt: null,
    acceptedByMembershipId: null,
    rejectedAt: null,
    rejectedByMembershipId: null,
    rejectionReason: null,
    preparationStartedAt: null,
    preparationStartedByMembershipId: null,
    updatedAt: "2026-05-13T10:00:00Z",
    ...overrides,
  };
}

function renderRow(inbox: ApiPharmacyInboxItem, onMutated = vi.fn()) {
  return render(
    <MemoryRouter>
      <PharmacyInboxRowActions inbox={inbox} onMutated={onMutated} />
    </MemoryRouter>,
  );
}

function hasForbiddenCtas(): boolean {
  // Word-boundary regex so we don't false-match legitimate text.
  const re = /\bpay\b|\bpayment\b|\bstripe\b|\bdeliver\b|\bdelivery\b|qr code|\bscan\b/i;
  return Array.from(document.querySelectorAll("button, a, [role='alert']"))
    .some((el) => re.test((el as HTMLElement).textContent ?? ""));
}

describe("PharmacyInboxRowActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Accept + Reject for `received` rows only", () => {
    renderRow(fakeInbox({ status: "received" }));
    expect(screen.getByTestId("inbox-accept")).toBeInTheDocument();
    expect(screen.getByTestId("inbox-reject-open")).toBeInTheDocument();
    expect(
      screen.queryByTestId("inbox-open-preparation"),
    ).toBeNull();
    expect(hasForbiddenCtas()).toBe(false);
  });

  it("renders Open preparation for `accepted`/`preparing`/`ready`", () => {
    for (const status of ["accepted", "preparing", "ready"] as const) {
      cleanup();
      renderRow(fakeInbox({ status }));
      expect(
        screen.getByTestId("inbox-open-preparation"),
      ).toBeInTheDocument();
      expect(screen.queryByTestId("inbox-accept")).toBeNull();
      expect(screen.queryByTestId("inbox-reject-open")).toBeNull();
    }
  });

  it("renders a dash for terminal statuses", () => {
    for (const status of ["rejected", "dispensed", "cancelled"] as const) {
      cleanup();
      renderRow(fakeInbox({ status }));
      expect(screen.queryByTestId("inbox-accept")).toBeNull();
      expect(screen.queryByTestId("inbox-reject-open")).toBeNull();
      expect(screen.queryByTestId("inbox-open-preparation")).toBeNull();
    }
  });

  it("accept success calls the API and fires onMutated", async () => {
    mockAccept.mockResolvedValueOnce(fakeInbox({ status: "accepted" }));
    const onMutated = vi.fn();
    const user = userEvent.setup();
    renderRow(fakeInbox({ status: "received" }), onMutated);
    await user.click(screen.getByTestId("inbox-accept"));
    await waitFor(() => {
      expect(mockAccept).toHaveBeenCalledWith("inb-1");
      expect(onMutated).toHaveBeenCalled();
      expect(toastSuccess).toHaveBeenCalled();
    });
  });

  it("accept failure surfaces a mapped error toast", async () => {
    mockAccept.mockRejectedValueOnce(
      new PrescriptionsApiError(
        409,
        "invalid_inbox_status",
        "Inbox row is in status accepted.",
      ),
    );
    const user = userEvent.setup();
    renderRow(fakeInbox({ status: "received" }));
    await user.click(screen.getByTestId("inbox-accept"));
    await waitFor(() => {
      expect(toastError).toHaveBeenCalled();
    });
    // mapped message should be the friendly invalid_inbox_status copy
    const arg = toastError.mock.calls[0]?.[0] as string;
    expect(arg).toMatch(/not in a state|reload/i);
  });

  it("reject success closes the modal and fires onMutated", async () => {
    mockReject.mockResolvedValueOnce(fakeInbox({ status: "rejected" }));
    const onMutated = vi.fn();
    const user = userEvent.setup();
    renderRow(fakeInbox({ status: "received" }), onMutated);
    await user.click(screen.getByTestId("inbox-reject-open"));
    await user.type(
      screen.getByTestId("reject-reason-input"),
      "out of stock",
    );
    await user.click(screen.getByTestId("reject-confirm"));
    await waitFor(() => {
      expect(mockReject).toHaveBeenCalledWith("inb-1", "out of stock");
      expect(onMutated).toHaveBeenCalled();
    });
  });

  it("reject failure renders an inline page-error inside the modal", async () => {
    mockReject.mockRejectedValueOnce(
      new PrescriptionsApiError(
        409,
        "invalid_inbox_status",
        "Inbox row is in status preparing.",
      ),
    );
    const user = userEvent.setup();
    renderRow(fakeInbox({ status: "received" }));
    await user.click(screen.getByTestId("inbox-reject-open"));
    await user.type(
      screen.getByTestId("reject-reason-input"),
      "out of stock",
    );
    await user.click(screen.getByTestId("reject-confirm"));
    await waitFor(() => {
      expect(
        screen.getByTestId("reject-modal-page-error"),
      ).toBeInTheDocument();
    });
  });

  it("reject failure on rejectionReason field renders inline next to textarea", async () => {
    mockReject.mockRejectedValueOnce(
      new PrescriptionsApiError(
        400,
        "reason_too_long",
        "reason must be ≤ 1000 characters.",
      ),
    );
    const user = userEvent.setup();
    renderRow(fakeInbox({ status: "received" }));
    await user.click(screen.getByTestId("inbox-reject-open"));
    await user.type(screen.getByTestId("reject-reason-input"), "ok");
    await user.click(screen.getByTestId("reject-confirm"));
    await waitFor(() => {
      const fieldErr = document.querySelector(
        '[data-error-field="rejectionReason"]',
      );
      expect(fieldErr?.textContent).toMatch(/shorten|under 1,000/i);
    });
  });

  it("never renders payment / delivery / QR CTAs in any visibility state", () => {
    for (
      const status of [
        "received",
        "accepted",
        "preparing",
        "ready",
        "dispensed",
        "rejected",
        "cancelled",
      ] as const
    ) {
      cleanup();
      renderRow(fakeInbox({ status }));
      expect(hasForbiddenCtas()).toBe(false);
    }
  });
});
