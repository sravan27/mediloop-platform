/* @vitest-environment jsdom */
/**
 * Frontend PR 8 — `RecurringPlanActionsPanel` visibility + flows.
 *
 * Visibility matrix:
 *   doctor + active   → Pause + End + Cancel (no Resume)
 *   doctor + paused   → Resume + End + Cancel (no Pause)
 *   doctor + ended    → no panel
 *   doctor + cancelled → no panel
 *   vet + active      → same as doctor
 *   patient + active  → no panel
 *   pharmacist + active → no panel
 *
 * Flows:
 *   - Pause: single-click → API call → onMutated
 *   - End: opens modal, optional reason, destructive confirm
 *   - Cancel: opens modal, optional reason, destructive confirm
 *   - Error path: backend `invalid_plan_status` rendered in modal
 *
 * Strict negative checks: panel surface never mentions pharmacy /
 * payment / package / delivery / QR / "non-compliant".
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
    pauseRecurringPlan: vi.fn(),
    resumeRecurringPlan: vi.fn(),
    endRecurringPlan: vi.fn(),
    cancelRecurringPlan: vi.fn(),
  };
});

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { RecurringPlanActionsPanel } from "./RecurringPlanActionsPanel";
import {
  cancelRecurringPlan,
  endRecurringPlan,
  pauseRecurringPlan,
  resumeRecurringPlan,
  type ApiRecurringPlan,
  type RecurringPlanStatus,
} from "@/services/recurringApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

function makePlan(status: RecurringPlanStatus = "active"): ApiRecurringPlan {
  return {
    id: "plan-1",
    prescriptionId: "rx-1",
    prescriptionItemId: "item-1",
    patientId: "patient-1",
    cycleType: "monthly",
    cycleDays: null,
    status,
    totalAllowedRefills: 6,
    refillsUsed: 1,
    nextEligibleRefillDate: "2026-06-01",
    startDate: "2026-01-01",
    endDate: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-05-14T09:00:00.000Z",
  };
}

const FORBIDDEN_LEAKS =
  /\bpay\b|\bpayment\b|\bpharmacy basket\b|\bpackage\b|\bdelivery\b|\bqr code\b|non[- ]compliant|missed medication|severe risk/i;

beforeEach(() => {
  cleanup();
  vi.mocked(pauseRecurringPlan).mockReset();
  vi.mocked(resumeRecurringPlan).mockReset();
  vi.mocked(endRecurringPlan).mockReset();
  vi.mocked(cancelRecurringPlan).mockReset();
});

afterEach(() => {
  cleanup();
});

describe("RecurringPlanActionsPanel visibility", () => {
  it("shows Pause + End + Cancel for a doctor on an active plan", () => {
    render(<RecurringPlanActionsPanel plan={makePlan("active")} role="doctor" />);
    expect(screen.getByTestId("plan-action-pause")).toBeTruthy();
    expect(screen.getByTestId("plan-action-end")).toBeTruthy();
    expect(screen.getByTestId("plan-action-cancel")).toBeTruthy();
    expect(screen.queryByTestId("plan-action-resume")).toBeNull();
    expect(document.body.textContent ?? "").not.toMatch(FORBIDDEN_LEAKS);
  });

  it("shows Resume + End + Cancel on a paused plan", () => {
    render(
      <RecurringPlanActionsPanel plan={makePlan("paused")} role="doctor" />,
    );
    expect(screen.getByTestId("plan-action-resume")).toBeTruthy();
    expect(screen.getByTestId("plan-action-end")).toBeTruthy();
    expect(screen.getByTestId("plan-action-cancel")).toBeTruthy();
    expect(screen.queryByTestId("plan-action-pause")).toBeNull();
  });

  it("renders nothing on an ended plan", () => {
    const { container } = render(
      <RecurringPlanActionsPanel plan={makePlan("ended")} role="doctor" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing on a cancelled plan", () => {
    const { container } = render(
      <RecurringPlanActionsPanel
        plan={makePlan("cancelled")}
        role="doctor"
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing for a patient", () => {
    const { container } = render(
      <RecurringPlanActionsPanel plan={makePlan("active")} role="patient" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing for a pharmacist", () => {
    const { container } = render(
      <RecurringPlanActionsPanel
        plan={makePlan("active")}
        role="pharmacist"
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});

describe("RecurringPlanActionsPanel flows", () => {
  it("pause: single click hits API and fires onMutated", async () => {
    vi.mocked(pauseRecurringPlan).mockResolvedValue(makePlan("paused"));
    const onMutated = vi.fn();
    render(
      <RecurringPlanActionsPanel
        plan={makePlan("active")}
        role="doctor"
        onMutated={onMutated}
      />,
    );
    fireEvent.click(screen.getByTestId("plan-action-pause"));
    await waitFor(() => {
      expect(pauseRecurringPlan).toHaveBeenCalledWith("plan-1");
      expect(onMutated).toHaveBeenCalled();
    });
    // No modal popped — pause is single-click.
    expect(screen.queryByTestId("plan-lifecycle-modal-pause")).toBeNull();
  });

  it("resume: single click hits API and fires onMutated", async () => {
    vi.mocked(resumeRecurringPlan).mockResolvedValue(makePlan("active"));
    const onMutated = vi.fn();
    render(
      <RecurringPlanActionsPanel
        plan={makePlan("paused")}
        role="doctor"
        onMutated={onMutated}
      />,
    );
    fireEvent.click(screen.getByTestId("plan-action-resume"));
    await waitFor(() => {
      expect(resumeRecurringPlan).toHaveBeenCalledWith("plan-1");
      expect(onMutated).toHaveBeenCalled();
    });
  });

  it("end: opens modal, optional reason, destructive confirm", async () => {
    vi.mocked(endRecurringPlan).mockResolvedValue(makePlan("ended"));
    const onMutated = vi.fn();
    render(
      <RecurringPlanActionsPanel
        plan={makePlan("active")}
        role="doctor"
        onMutated={onMutated}
      />,
    );
    fireEvent.click(screen.getByTestId("plan-action-end"));
    expect(screen.getByTestId("plan-lifecycle-modal-end")).toBeTruthy();
    fireEvent.change(screen.getByTestId("plan-lifecycle-reason-end"), {
      target: { value: "treatment complete" },
    });
    fireEvent.click(screen.getByTestId("plan-lifecycle-confirm-end"));
    await waitFor(() => {
      expect(endRecurringPlan).toHaveBeenCalledWith(
        "plan-1",
        "treatment complete",
      );
      expect(onMutated).toHaveBeenCalled();
    });
  });

  it("end with no reason sends null to the backend", async () => {
    vi.mocked(endRecurringPlan).mockResolvedValue(makePlan("ended"));
    render(
      <RecurringPlanActionsPanel plan={makePlan("active")} role="doctor" />,
    );
    fireEvent.click(screen.getByTestId("plan-action-end"));
    fireEvent.click(screen.getByTestId("plan-lifecycle-confirm-end"));
    await waitFor(() => {
      expect(endRecurringPlan).toHaveBeenCalledWith("plan-1", null);
    });
  });

  it("cancel: opens modal and sends reason on confirm", async () => {
    vi.mocked(cancelRecurringPlan).mockResolvedValue(makePlan("cancelled"));
    render(
      <RecurringPlanActionsPanel plan={makePlan("active")} role="doctor" />,
    );
    fireEvent.click(screen.getByTestId("plan-action-cancel"));
    fireEvent.change(screen.getByTestId("plan-lifecycle-reason-cancel"), {
      target: { value: "set up for wrong patient" },
    });
    fireEvent.click(screen.getByTestId("plan-lifecycle-confirm-cancel"));
    await waitFor(() => {
      expect(cancelRecurringPlan).toHaveBeenCalledWith(
        "plan-1",
        "set up for wrong patient",
      );
    });
  });

  it("end failure renders mapped error inside the modal", async () => {
    vi.mocked(endRecurringPlan).mockRejectedValue(
      new PrescriptionsApiError(
        409,
        "invalid_plan_status",
        "Cannot transition.",
      ),
    );
    render(
      <RecurringPlanActionsPanel plan={makePlan("active")} role="doctor" />,
    );
    fireEvent.click(screen.getByTestId("plan-action-end"));
    fireEvent.click(screen.getByTestId("plan-lifecycle-confirm-end"));
    await waitFor(() => {
      expect(
        screen.getByTestId("plan-lifecycle-error-end").textContent ?? "",
      ).toMatch(/can't make that transition/i);
    });
  });

  it("pause failure goes through toast, not an inline banner", async () => {
    const { toast } = await import("sonner");
    vi.mocked(pauseRecurringPlan).mockRejectedValue(
      new PrescriptionsApiError(404, "plan_not_found", "Not found."),
    );
    render(
      <RecurringPlanActionsPanel plan={makePlan("active")} role="doctor" />,
    );
    fireEvent.click(screen.getByTestId("plan-action-pause"));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalled();
    });
    expect(screen.queryByTestId("plan-lifecycle-error-pause")).toBeNull();
  });

  it("uses non-accusatory copy on the panel", () => {
    render(
      <RecurringPlanActionsPanel plan={makePlan("active")} role="doctor" />,
    );
    const body = document.body.textContent ?? "";
    expect(body).not.toMatch(/non[- ]compliant/i);
    expect(body).not.toMatch(/missed medication/i);
    expect(body).not.toMatch(/severe risk/i);
    // Required CTAs use the prescribed wording.
    expect(body).toMatch(/Pause refill reminders/i);
  });
});
