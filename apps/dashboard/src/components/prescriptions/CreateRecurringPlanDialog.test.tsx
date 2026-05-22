/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CreateRecurringPlanDialog } from "./CreateRecurringPlanDialog";
import type { ApiPrescriptionItem } from "@/services/prescriptionsApi";

const baseItem: ApiPrescriptionItem = {
  id: "it-1",
  prescriptionId: "rx-1",
  medicationCode: "X",
  medicationCodeSystem: "CIP",
  medicationName: "Test med",
  activeSubstance: null,
  dosageForm: null,
  strength: null,
  prescribedQuantity: 30,
  unit: "tablet",
  boxSize: null,
  doseAmount: null,
  doseUnit: null,
  frequencyPerDay: 1,
  durationDays: null,
  route: null,
  substitutionAllowed: true,
  genericGroupCode: null,
  isControlledOrSecured: false,
  instructions: null,
  structuredDosage: null,
  createdAt: "2026-05-01T00:00:00Z",
};

describe("CreateRecurringPlanDialog", () => {
  it("renders secured refill mode radios", () => {
    render(
      <CreateRecurringPlanDialog
        open
        prescriptionId="rx-1"
        item={baseItem}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByTestId("secured-refill-mode-group")).toBeInTheDocument();
    expect(screen.getByLabelText(/Inherit/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Required/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Off$/i)).toBeInTheDocument();
  });

  it("shows manual-review hint when structured dosage requires review", () => {
    render(
      <CreateRecurringPlanDialog
        open
        prescriptionId="rx-1"
        item={{
          ...baseItem,
          frequencyPerDay: null,
          structuredDosage: {
            schemaVersion: 1,
            frequency: { type: "specific_times", times: ["08:00"] },
            requiresManualReview: true,
          },
        }}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByTestId("dosage-manual-review-hint")).toBeInTheDocument();
    expect(screen.getByTestId("create-recurring-plan-submit")).not.toBeDisabled();
  });

  it("disables submit when frequency cannot be estimated", () => {
    render(
      <CreateRecurringPlanDialog
        open
        prescriptionId="rx-1"
        item={{ ...baseItem, frequencyPerDay: null, structuredDosage: null }}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByTestId("create-recurring-plan-submit")).toBeDisabled();
  });
});
