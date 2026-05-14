/* @vitest-environment jsdom */
/**
 * Frontend PR 9 — `DoseConfirmationTimelineCard` tests.
 *
 * Pins the safety contract:
 *   - Patient + prescriber + superadmin render the timeline.
 *   - Pharmacist / delivery_provider render `null` (defence in
 *     depth on top of the backend's route guard).
 *   - "Dose confirmations are not included in the adherence score
 *     yet." disclaimer is present on every render.
 *   - No edit / delete / re-classify controls in the prescriber
 *     view — strictly read-only.
 *   - Wording uses no `BANNED_TERMS`.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { DoseConfirmationTimelineCard } from "./DoseConfirmationTimelineCard";
import type { ApiDoseConfirmation } from "@/services/adherenceApi";
import { BANNED_TERMS } from "@/lib/adherence/adherenceCopy";

const ROWS: ApiDoseConfirmation[] = [
  {
    id: "dc-1",
    recurringPlanId: "plan-1",
    prescriptionItemId: "item-1",
    patientId: "patient-1",
    animalId: null,
    scheduledAt: null,
    confirmedAt: "2026-05-14T18:00:00.000Z",
    action: "taken",
    note: "felt fine",
    source: "patient_app",
    createdAt: "2026-05-14T18:00:00.000Z",
  },
  {
    id: "dc-2",
    recurringPlanId: "plan-1",
    prescriptionItemId: "item-1",
    patientId: "patient-1",
    animalId: null,
    scheduledAt: null,
    confirmedAt: "2026-05-13T08:00:00.000Z",
    action: "skipped",
    note: null,
    source: "patient_app",
    createdAt: "2026-05-13T08:00:00.000Z",
  },
];

beforeEach(() => cleanup());
afterEach(() => cleanup());

describe("DoseConfirmationTimelineCard — visibility matrix", () => {
  it.each([
    ["patient"],
    ["doctor"],
    ["veterinarian"],
    ["superadmin"],
  ])("renders the timeline for role=%s", (role) => {
    render(
      <DoseConfirmationTimelineCard role={role} entries={ROWS} />,
    );
    expect(screen.getByTestId("dose-confirmation-timeline")).toBeTruthy();
    expect(screen.getByTestId("dose-timeline-list")).toBeTruthy();
  });

  it.each([
    ["pharmacist"],
    ["delivery_provider"],
    ["scribe"],
    [""],
    [undefined],
  ])(
    "renders nothing for role=%s (defence in depth)",
    (role) => {
      const { container } = render(
        <DoseConfirmationTimelineCard
          role={role as string | undefined}
          entries={ROWS}
        />,
      );
      expect(container.firstChild).toBeNull();
    },
  );
});

describe("DoseConfirmationTimelineCard — score disclaimer", () => {
  it("renders the no-score disclaimer for both audiences", () => {
    for (const role of ["patient", "doctor"]) {
      cleanup();
      render(
        <DoseConfirmationTimelineCard role={role} entries={ROWS} />,
      );
      const txt =
        screen.getByTestId("dose-timeline-score-disclaimer").textContent ?? "";
      expect(txt).toMatch(/not included in the adherence score/i);
    }
  });
});

describe("DoseConfirmationTimelineCard — rendering", () => {
  it("uses 'Your dose log' for patients", () => {
    render(
      <DoseConfirmationTimelineCard role="patient" entries={ROWS} />,
    );
    expect(screen.getByText(/your dose log/i)).toBeTruthy();
  });

  it("uses the prescriber title for clinicians", () => {
    render(
      <DoseConfirmationTimelineCard role="doctor" entries={ROWS} />,
    );
    expect(screen.getByText(/patient-reported dose log/i)).toBeTruthy();
    expect(screen.getByText(/read-only for clinicians/i)).toBeTruthy();
  });

  it("renders the note when present and omits when null", () => {
    render(
      <DoseConfirmationTimelineCard role="doctor" entries={ROWS} />,
    );
    expect(screen.getByTestId("dose-note-dc-1").textContent ?? "")
      .toContain("felt fine");
    expect(screen.queryByTestId("dose-note-dc-2")).toBeNull();
  });

  it("shows an empty-state copy for each audience when entries is []", () => {
    cleanup();
    render(
      <DoseConfirmationTimelineCard role="patient" entries={[]} />,
    );
    expect(screen.getByText(/no dose logs yet/i)).toBeTruthy();

    cleanup();
    render(
      <DoseConfirmationTimelineCard role="doctor" entries={[]} />,
    );
    expect(screen.getByText(/no patient-reported dose entries/i)).toBeTruthy();
  });

  it("has no edit / delete / re-classify controls on the prescriber view (read-only)", () => {
    render(
      <DoseConfirmationTimelineCard role="doctor" entries={ROWS} />,
    );
    // We don't render any button anywhere in this card.
    expect(document.querySelectorAll("button").length).toBe(0);
  });
});

describe("DoseConfirmationTimelineCard — non-accusatory copy", () => {
  it("the rendered DOM never contains BANNED_TERMS", () => {
    render(
      <DoseConfirmationTimelineCard role="patient" entries={ROWS} />,
    );
    const txt = (document.body.textContent ?? "").toLowerCase();
    for (const t of BANNED_TERMS) {
      expect(txt).not.toContain(t.toLowerCase());
    }
  });
});
