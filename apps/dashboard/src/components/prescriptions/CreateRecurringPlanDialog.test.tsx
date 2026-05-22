/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CreateRecurringPlanDialog } from "./CreateRecurringPlanDialog";
import type { ApiPrescriptionItem } from "@/services/prescriptionsApi";

const mockPreview = vi.fn();

vi.mock("@/services/prescriptionsApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/prescriptionsApi")
  >("@/services/prescriptionsApi");
  return {
    ...actual,
    previewRefillScheduling: (...a: unknown[]) => mockPreview(...a),
  };
});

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

function renderDialog(item: ApiPrescriptionItem = baseItem) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <CreateRecurringPlanDialog
        open
        prescriptionId="rx-1"
        item={item}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockPreview.mockReset();
  mockPreview.mockResolvedValue({
    nextRefillDueDate: "2026-06-01",
    estimatedRunOutDate: "2026-06-06",
    confidence: "high",
    reasonCodes: [],
    manualReviewRequired: false,
    unitsPerDay: 1,
    daysSupply: 30,
    reminderBufferDays: 5,
    nextCycleEligibleDate: null,
  });
});

describe("CreateRecurringPlanDialog", () => {
  it("renders secured refill mode radios", () => {
    renderDialog();
    expect(screen.getByTestId("secured-refill-mode-group")).toBeInTheDocument();
    expect(screen.getByLabelText(/Inherit/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Required/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Off$/i)).toBeInTheDocument();
  });

  it("shows manual-review hint when structured dosage requires review", () => {
    renderDialog({
      ...baseItem,
      frequencyPerDay: null,
      structuredDosage: {
        schemaVersion: 1,
        frequency: { type: "specific_times", times: ["08:00"] },
        requiresManualReview: true,
      },
    });
    expect(screen.getByTestId("dosage-manual-review-hint")).toBeInTheDocument();
    expect(screen.getByTestId("create-recurring-plan-submit")).not.toBeDisabled();
  });

  it("disables submit when frequency cannot be estimated", () => {
    renderDialog({ ...baseItem, frequencyPerDay: null, structuredDosage: null });
    expect(screen.getByTestId("create-recurring-plan-submit")).toBeDisabled();
  });
});
