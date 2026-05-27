/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import { DraftPrescriptionForm } from "./DraftPrescriptionForm";

vi.mock("@/components/prescriptions/PatientSearchSelect", () => ({
  PatientSearchSelect: ({
    value,
    selectedPatient,
    onPatientIdChange,
    onSelectedPatientChange,
    errorMessage,
  }: {
    value: string;
    selectedPatient: { id: string; fullName: string } | null;
    onPatientIdChange: (id: string) => void;
    onSelectedPatientChange: (p: Record<string, unknown> | null) => void;
    errorMessage?: string;
  }) => (
    <div data-testid="patient-search-select-mock">
      <label htmlFor="patient-mock">Patient</label>
      <input
        id="patient-mock"
        data-testid="patient-picker-mock"
        value={selectedPatient?.fullName ?? ""}
        onChange={(e) => {
          const name = e.target.value;
          if (name) {
            onPatientIdChange("pat-1");
            onSelectedPatientChange({
              id: "pat-1",
              fullName: name,
              dateOfBirth: null,
              ageYears: null,
              patientReference: "CNS123",
              email: null,
              healthcareCountryCode: "LU",
              addressCountryCode: null,
              lastPrescriptionCountryCode: null,
            });
          } else {
            onPatientIdChange("");
            onSelectedPatientChange(null);
          }
        }}
      />
      <input type="hidden" data-testid="patient-id-hidden" value={value} readOnly />
      {errorMessage ? <p data-error-field="patientId">{errorMessage}</p> : null}
    </div>
  ),
}));

describe("DraftPrescriptionForm — create mode", () => {
  it("does not render a prominent country dropdown by default", () => {
    render(
      <DraftPrescriptionForm
        mode="create"
        actorRole="doctor"
        onSubmit={() => {}}
      />,
    );
    expect(screen.queryByLabelText(/^Country$/i)).toBeNull();
    expect(screen.getByTestId("prescription-jurisdiction-field")).toBeInTheDocument();
  });

  it("renders animal field only when actorRole=veterinarian", () => {
    const { rerender } = render(
      <DraftPrescriptionForm
        mode="create"
        actorRole="doctor"
        onSubmit={() => {}}
      />,
    );
    expect(screen.queryByTestId("animal-id-field")).toBeNull();

    rerender(
      <DraftPrescriptionForm
        mode="create"
        actorRole="veterinarian"
        onSubmit={() => {}}
      />,
    );
    expect(screen.getByTestId("animal-id-field")).toBeInTheDocument();
  });

  it("blocks submit when patient is missing", async () => {
    const onSubmit = vi.fn();
    render(
      <DraftPrescriptionForm
        mode="create"
        actorRole="doctor"
        onSubmit={onSubmit}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Create draft/i }));
    await waitFor(() => {
      expect(
        document.querySelector("[data-error-field=patientId]"),
      ).not.toBeNull();
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("auto-fills jurisdiction from patient and submits", async () => {
    const onSubmit = vi.fn();
    render(
      <DraftPrescriptionForm
        mode="create"
        actorRole="doctor"
        onSubmit={onSubmit}
      />,
    );
    fireEvent.change(screen.getByTestId("patient-picker-mock"), {
      target: { value: "Jane Doe" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create draft/i }));
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      countryCode: "LU",
      jurisdictionSource: "patient_healthcare",
      patientId: "pat-1",
    });
  });

  it("hides country/patient fields in edit mode", () => {
    render(
      <DraftPrescriptionForm
        mode="edit"
        actorRole="doctor"
        initialValues={{
          countryCode: "LU",
          patientId: "pat-1",
          prescriptionType: "secure",
          recurrenceType: "recurring",
          clinicalContext: "ongoing",
        }}
        onSubmit={() => {}}
      />,
    );
    expect(screen.queryByTestId("prescription-jurisdiction-field")).toBeNull();
    expect(screen.queryByTestId("patient-search-select-mock")).toBeNull();
  });
});
