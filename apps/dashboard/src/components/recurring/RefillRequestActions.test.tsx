/* @vitest-environment jsdom */
/**
 * Frontend PR 8 — `RefillRequestActions` visibility + flows.
 *
 * Pins the role / status matrix:
 *   - doctor + pending_doctor_approval   → Approve + Reject visible
 *   - veterinarian + pending             → same
 *   - patient + pending                  → NO actions
 *   - doctor + approved / rejected / etc → NO actions
 *
 * Plus the approve + reject happy paths and the reject server-error
 * surface (field-error wins over page-error).
 *
 * Strict negative checks: pharmacy / payment / package / delivery /
 * QR / "non-compliant" wording must never appear in this surface.
 */
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

vi.mock("@/services/recurringApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/recurringApi")>(
    "@/services/recurringApi",
  );
  return {
    ...actual,
    approveRefillRequest: vi.fn(),
    rejectRefillRequest: vi.fn(),
  };
});

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { RefillRequestActions } from "./RefillRequestActions";
import {
  approveRefillRequest,
  rejectRefillRequest,
  type ApiRefillRequest,
  type RefillRequestStatus,
} from "@/services/recurringApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

function makeRefill(
  status: RefillRequestStatus = "pending_doctor_approval",
): ApiRefillRequest {
  return {
    id: "refill-1",
    recurringPlanId: "plan-1",
    prescriptionItemId: "item-1",
    patientId: "patient-1",
    triggeredBy: "patient",
    status,
    pharmacyTenantId: null,
    resultingOrderId: null,
    doctorDecisionUserId: null,
    doctorDecisionAt: null,
    doctorRejectionReason: null,
    createdAt: "2026-05-14T08:00:00.000Z",
    updatedAt: "2026-05-14T08:00:00.000Z",
  };
}

const FORBIDDEN_LEAKS =
  /\bpay\b|\bpayment\b|\bpharmacy basket\b|\bpackage\b|\bdelivery\b|\bqr code\b|non[- ]compliant|missed medication/i;

beforeEach(() => {
  cleanup();
  vi.mocked(approveRefillRequest).mockReset();
  vi.mocked(rejectRefillRequest).mockReset();
});

afterEach(() => {
  cleanup();
});

describe("RefillRequestActions", () => {
  // ---------------- visibility ----------------

  it("renders Approve + Reject for a doctor on a pending refill", () => {
    render(<RefillRequestActions refill={makeRefill()} role="doctor" />);
    expect(screen.getByTestId("refill-approve")).toBeTruthy();
    expect(screen.getByTestId("refill-reject-open")).toBeTruthy();
    expect(document.body.textContent ?? "").not.toMatch(FORBIDDEN_LEAKS);
  });

  it("renders both actions for a veterinarian", () => {
    render(
      <RefillRequestActions refill={makeRefill()} role="veterinarian" />,
    );
    expect(screen.getByTestId("refill-approve")).toBeTruthy();
    expect(screen.getByTestId("refill-reject-open")).toBeTruthy();
  });

  it("renders nothing for a patient", () => {
    const { container } = render(
      <RefillRequestActions refill={makeRefill()} role="patient" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing for a pharmacist", () => {
    const { container } = render(
      <RefillRequestActions refill={makeRefill()} role="pharmacist" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing for a doctor when refill is approved already", () => {
    const { container } = render(
      <RefillRequestActions refill={makeRefill("approved")} role="doctor" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing for a doctor when refill is sent_to_pharmacy", () => {
    const { container } = render(
      <RefillRequestActions
        refill={makeRefill("sent_to_pharmacy")}
        role="doctor"
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  // ---------------- approve happy + error ----------------

  it("approve success calls the API and invokes onMutated", async () => {
    vi.mocked(approveRefillRequest).mockResolvedValue({
      request: makeRefill("approved"),
    });
    const onMutated = vi.fn();
    render(
      <RefillRequestActions
        refill={makeRefill()}
        role="doctor"
        onMutated={onMutated}
      />,
    );
    fireEvent.click(screen.getByTestId("refill-approve"));
    await waitFor(() => {
      expect(approveRefillRequest).toHaveBeenCalledWith("refill-1");
      expect(onMutated).toHaveBeenCalled();
    });
  });

  it("approve failure surfaces mapped error via toast (no inline banner)", async () => {
    const { toast } = await import("sonner");
    vi.mocked(approveRefillRequest).mockRejectedValue(
      new PrescriptionsApiError(
        409,
        "invalid_request_status",
        "Bad state.",
      ),
    );
    render(
      <RefillRequestActions refill={makeRefill()} role="doctor" />,
    );
    fireEvent.click(screen.getByTestId("refill-approve"));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalled();
      const arg = (vi.mocked(toast.error).mock.calls[0]?.[0] ?? "") as string;
      expect(arg).toMatch(/no longer awaiting/i);
    });
  });

  // ---------------- reject happy + field-error ----------------

  it("reject opens modal, sends reason, invokes onMutated", async () => {
    vi.mocked(rejectRefillRequest).mockResolvedValue(makeRefill("rejected"));
    const onMutated = vi.fn();
    render(
      <RefillRequestActions
        refill={makeRefill()}
        role="doctor"
        onMutated={onMutated}
      />,
    );
    fireEvent.click(screen.getByTestId("refill-reject-open"));
    fireEvent.change(screen.getByTestId("rejection-reason"), {
      target: { value: "needs follow-up" },
    });
    fireEvent.click(screen.getByTestId("refill-reject-confirm"));

    await waitFor(() => {
      expect(rejectRefillRequest).toHaveBeenCalledWith("refill-1", {
        reason: "needs follow-up",
      });
      expect(onMutated).toHaveBeenCalled();
    });
  });

  it("reject failure with missing_rejection_reason renders the field error", async () => {
    vi.mocked(rejectRefillRequest).mockRejectedValue(
      new PrescriptionsApiError(
        400,
        "missing_rejection_reason",
        "Reason required.",
      ),
    );
    render(
      <RefillRequestActions refill={makeRefill()} role="doctor" />,
    );
    fireEvent.click(screen.getByTestId("refill-reject-open"));
    fireEvent.change(screen.getByTestId("rejection-reason"), {
      target: { value: "some text" },
    });
    fireEvent.click(screen.getByTestId("refill-reject-confirm"));

    await waitFor(() => {
      expect(
        screen.getByTestId("rejection-reason-error").textContent ?? "",
      ).toMatch(/short reason for rejecting/i);
    });
    // Page-level error banner stays hidden — this is a field-level error.
    expect(screen.queryByTestId("refill-reject-error")).toBeNull();
  });

  it("reject failure with a generic backend error renders the page-level banner", async () => {
    vi.mocked(rejectRefillRequest).mockRejectedValue(
      new PrescriptionsApiError(
        409,
        "invalid_request_status",
        "Bad state.",
      ),
    );
    render(
      <RefillRequestActions refill={makeRefill()} role="doctor" />,
    );
    fireEvent.click(screen.getByTestId("refill-reject-open"));
    fireEvent.change(screen.getByTestId("rejection-reason"), {
      target: { value: "still bad" },
    });
    fireEvent.click(screen.getByTestId("refill-reject-confirm"));

    await waitFor(() => {
      expect(screen.getByTestId("refill-reject-error").textContent ?? "")
        .toMatch(/no longer awaiting/i);
    });
  });
});
