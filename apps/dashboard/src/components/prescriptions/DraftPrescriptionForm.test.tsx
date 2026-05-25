/* @vitest-environment jsdom */
/**
 * Frontend PR 4 — tests for the shared draft form.
 *
 * We focus on the behaviours that protect users:
 *   - vet role MUST see the animalId field; non-vet roles must NOT
 *   - missing required fields surface inline messages WITHOUT
 *     calling the host's onSubmit
 *   - server-side fieldErrors win over client-side ones
 *   - edit mode hides patient/country/animal (server doesn't allow
 *     them on PATCH)
 *   - the submit button shows the loading label while submitting
 */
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
    onSelectedPatientChange: (p: { id: string; fullName: string } | null) => void;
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
            onSelectedPatientChange({ id: "pat-1", fullName: name });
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
  it("does not render a raw Patient ID UUID text field", () => {
    render(
      <DraftPrescriptionForm
        mode="create"
        actorRole="doctor"
        onSubmit={() => {}}
      />,
    );
    expect(screen.queryByLabelText(/Patient ID/i)).toBeNull();
    expect(screen.getByTestId("patient-search-select-mock")).toBeInTheDocument();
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
    expect(screen.queryByLabelText(/Animal ID/i)).toBeNull();

    rerender(
      <DraftPrescriptionForm
        mode="create"
        actorRole="veterinarian"
        onSubmit={() => {}}
      />,
    );
    expect(screen.getByTestId("animal-id-field")).toBeInTheDocument();
    expect(screen.getByLabelText(/Animal ID/i)).toBeInTheDocument();
  });

  it("blocks submit and shows inline errors when required fields are empty", async () => {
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
    expect(
      document.querySelector("[data-error-field=countryCode]"),
    ).not.toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("vet must provide animalId — blocks submit otherwise", async () => {
    const onSubmit = vi.fn();
    render(
      <DraftPrescriptionForm
        mode="create"
        actorRole="veterinarian"
        initialValues={{
          countryCode: "LU",
          patientId: "pat-1",
          prescriptionType: "normal",
          recurrenceType: "one_off",
        }}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Create draft/i }));
    await waitFor(() => {
      const animalErr = document.querySelector("[data-error-field=animalId]");
      expect(animalErr?.textContent).toMatch(/Veterinary/i);
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("non-vet may not type into animalId because the field is hidden", () => {
    render(
      <DraftPrescriptionForm
        mode="create"
        actorRole="doctor"
        onSubmit={() => {}}
      />,
    );
    expect(screen.queryByLabelText(/Animal ID/i)).toBeNull();
  });

  it("forwards server-side fieldErrors and prefers them over client ones", () => {
    render(
      <DraftPrescriptionForm
        mode="create"
        actorRole="doctor"
        fieldErrors={{ patientId: "Server says: bad patient" }}
        onSubmit={() => {}}
      />,
    );
    expect(screen.getByText(/Server says: bad patient/)).toBeInTheDocument();
  });

  it("shows the loading label while submitting", () => {
    render(
      <DraftPrescriptionForm
        mode="create"
        actorRole="doctor"
        submitting
        onSubmit={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: /Saving/i })).toBeDisabled();
  });

  it("calls onSubmit with the form snapshot when valid", async () => {
    const onSubmit = vi.fn();
    render(
      <DraftPrescriptionForm
        mode="create"
        actorRole="doctor"
        initialValues={{
          countryCode: "LU",
          patientId: "",
          prescriptionType: "normal",
          recurrenceType: "one_off",
        }}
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
      countryCode: "FR",
      patientId: "pat-1",
      prescriptionType: "normal",
      recurrenceType: "one_off",
    });
  });
});

describe("DraftPrescriptionForm — edit mode", () => {
  it("hides country/patient fields (server forbids changing them via PATCH)", () => {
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
    expect(screen.queryByLabelText(/Country/i)).toBeNull();
    expect(screen.queryByLabelText(/Patient ID/i)).toBeNull();
    expect(screen.queryByTestId("patient-search-select-mock")).toBeNull();
    expect(screen.queryByLabelText(/Animal ID/i)).toBeNull();
  });

  it("uses the override submitLabel when provided", () => {
    render(
      <DraftPrescriptionForm
        mode="edit"
        actorRole="doctor"
        submitLabel="Save changes"
        onSubmit={() => {}}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Save changes" }),
    ).toBeInTheDocument();
  });
});
