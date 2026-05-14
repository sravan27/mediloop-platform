/* @vitest-environment jsdom */
/**
 * Frontend PR 9 — `DoseConfirmationLogCard` tests.
 *
 * Pins the safety contract:
 *   - Patient-only visibility. All other roles render `null`.
 *   - "Dose confirmations are not included in the adherence score
 *     yet." disclaimer is present on both the card and the dialog.
 *   - Action picker required before submit.
 *   - Empty note collapses to `null` on the wire — never `""`.
 *   - Backend field errors (`invalid_action` / `invalid_note`)
 *     render inline next to the right field; generic errors render
 *     in the page-level banner.
 *   - Wording uses no `BANNED_TERMS` (accusation-guard).
 */

import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

beforeAll(() => {
  // Radix's RadioGroup uses `useSize` which needs ResizeObserver.
  // jsdom doesn't ship one — stub it the same way the other
  // Radix-heavy tests in this repo do.
  (globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver =
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
});

const mockCreate = vi.fn();
vi.mock("@/services/adherenceApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/adherenceApi")
  >("@/services/adherenceApi");
  return {
    ...actual,
    createDoseConfirmation: (...args: unknown[]) => mockCreate(...args),
  };
});

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// Imported AFTER the mock so the module wraps `createDoseConfirmation`.
import { DoseConfirmationLogCard } from "./DoseConfirmationLogCard";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { BANNED_TERMS } from "@/lib/adherence/adherenceCopy";

beforeEach(() => {
  mockCreate.mockReset();
  cleanup();
});
afterEach(() => {
  cleanup();
});

describe("DoseConfirmationLogCard — visibility matrix", () => {
  it.each([
    ["doctor"],
    ["veterinarian"],
    ["pharmacist"],
    ["delivery_provider"],
    ["superadmin"],
  ])("renders nothing for role=%s", (role) => {
    const { container } = render(
      <DoseConfirmationLogCard planId="plan-1" role={role} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders the card for role=patient", () => {
    render(<DoseConfirmationLogCard planId="plan-1" role="patient" />);
    expect(screen.getByTestId("dose-confirmation-log-card")).toBeTruthy();
    expect(screen.getByTestId("dose-log-open")).toBeTruthy();
  });
});

describe("DoseConfirmationLogCard — score disclaimer", () => {
  it("always renders the no-score disclaimer on the card", () => {
    render(<DoseConfirmationLogCard planId="plan-1" role="patient" />);
    const txt = screen.getByTestId("dose-score-disclaimer").textContent ?? "";
    expect(txt).toMatch(/not included in the adherence score/i);
  });

  it("repeats the disclaimer inside the dialog", () => {
    render(<DoseConfirmationLogCard planId="plan-1" role="patient" />);
    fireEvent.click(screen.getByTestId("dose-log-open"));
    const txt =
      screen.getByTestId("dose-score-disclaimer-dialog").textContent ?? "";
    expect(txt).toMatch(/not included in the adherence score/i);
  });
});

describe("DoseConfirmationLogCard — submit flow", () => {
  it("blocks submit until an action is picked", async () => {
    render(<DoseConfirmationLogCard planId="plan-1" role="patient" />);
    fireEvent.click(screen.getByTestId("dose-log-open"));
    fireEvent.submit(screen.getByTestId("dose-log-form"));
    await waitFor(() => {
      expect(screen.getByTestId("dose-action-error").textContent ?? "")
        .toMatch(/pick how this dose went/i);
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("submits with the picked action and a trimmed note", async () => {
    mockCreate.mockResolvedValue({
      id: "dc-1",
      recurringPlanId: "plan-1",
      prescriptionItemId: "item-1",
      patientId: "patient-1",
      animalId: null,
      scheduledAt: null,
      confirmedAt: "2026-05-14T18:00:00.000Z",
      action: "skipped",
      note: "felt drowsy",
      source: "patient_app",
      createdAt: "2026-05-14T18:00:00.000Z",
    });
    const onLogged = vi.fn();
    render(
      <DoseConfirmationLogCard
        planId="plan-1"
        role="patient"
        onLogged={onLogged}
      />,
    );
    fireEvent.click(screen.getByTestId("dose-log-open"));
    fireEvent.click(screen.getByTestId("dose-action-skipped"));
    fireEvent.change(screen.getByTestId("dose-note"), {
      target: { value: "  felt drowsy  " },
    });
    fireEvent.click(screen.getByTestId("dose-log-submit"));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate).toHaveBeenCalledWith({
      recurringPlanId: "plan-1",
      action: "skipped",
      note: "felt drowsy",
    });
    await waitFor(() => expect(onLogged).toHaveBeenCalledTimes(1));
  });

  it("sends note=null when the field is left empty", async () => {
    mockCreate.mockResolvedValue({
      id: "dc-1",
      recurringPlanId: "plan-1",
      prescriptionItemId: "item-1",
      patientId: "patient-1",
      animalId: null,
      scheduledAt: null,
      confirmedAt: "2026-05-14T18:00:00.000Z",
      action: "taken",
      note: null,
      source: "patient_app",
      createdAt: "2026-05-14T18:00:00.000Z",
    });
    render(<DoseConfirmationLogCard planId="plan-1" role="patient" />);
    fireEvent.click(screen.getByTestId("dose-log-open"));
    fireEvent.click(screen.getByTestId("dose-action-taken"));
    fireEvent.click(screen.getByTestId("dose-log-submit"));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0][0].note).toBeNull();
  });

  it("renders field errors next to the relevant field", async () => {
    mockCreate.mockRejectedValue(
      new PrescriptionsApiError(400, "invalid_note", "bad note"),
    );
    render(<DoseConfirmationLogCard planId="plan-1" role="patient" />);
    fireEvent.click(screen.getByTestId("dose-log-open"));
    fireEvent.click(screen.getByTestId("dose-action-taken"));
    fireEvent.change(screen.getByTestId("dose-note"), {
      target: { value: "x" },
    });
    fireEvent.click(screen.getByTestId("dose-log-submit"));
    await waitFor(() => {
      expect(screen.getByTestId("dose-note-error").textContent ?? "")
        .toMatch(/can't be empty|note/i);
    });
  });

  it("renders generic backend errors in the page banner", async () => {
    mockCreate.mockRejectedValue(
      new PrescriptionsApiError(
        404,
        "plan_not_found",
        "Recurring plan does not exist.",
      ),
    );
    render(<DoseConfirmationLogCard planId="plan-1" role="patient" />);
    fireEvent.click(screen.getByTestId("dose-log-open"));
    fireEvent.click(screen.getByTestId("dose-action-taken"));
    fireEvent.click(screen.getByTestId("dose-log-submit"));
    await waitFor(() => {
      expect(screen.getByTestId("dose-log-error").textContent ?? "")
        .toMatch(/not found/i);
    });
  });

  it("renders a counter and caps note input at 280 chars", () => {
    render(<DoseConfirmationLogCard planId="plan-1" role="patient" />);
    fireEvent.click(screen.getByTestId("dose-log-open"));
    const note = screen.getByTestId("dose-note") as HTMLTextAreaElement;
    expect(note.maxLength).toBe(280);
    fireEvent.change(note, { target: { value: "abcde" } });
    expect(screen.getByTestId("dose-note-counter").textContent ?? "").toMatch(
      /5\/280/,
    );
  });
});

describe("DoseConfirmationLogCard — non-accusatory copy", () => {
  it("the rendered DOM never contains BANNED_TERMS", () => {
    render(<DoseConfirmationLogCard planId="plan-1" role="patient" />);
    fireEvent.click(screen.getByTestId("dose-log-open"));
    const txt = (document.body.textContent ?? "").toLowerCase();
    for (const t of BANNED_TERMS) {
      expect(txt).not.toContain(t.toLowerCase());
    }
  });

  it("avoids alarming framing on the trigger card", () => {
    render(<DoseConfirmationLogCard planId="plan-1" role="patient" />);
    const txt = (document.body.textContent ?? "").toLowerCase();
    expect(txt).not.toMatch(/violation/);
    expect(txt).not.toMatch(/failure/);
    expect(txt).not.toMatch(/alarm/);
    expect(txt).not.toMatch(/audit/);
  });
});
