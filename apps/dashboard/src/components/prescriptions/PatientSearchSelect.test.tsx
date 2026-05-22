/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import { PatientSearchSelect } from "./PatientSearchSelect";
import type { DoctorPatientLookupRow } from "@/services/doctorPatientsApi";

const mockSearch = vi.fn();

vi.mock("@/services/doctorPatientsApi", () => ({
  searchDoctorPatientsApi: (...args: unknown[]) => mockSearch(...args),
}));

const PATIENT: DoctorPatientLookupRow = {
  id: "22222222-2222-4222-8222-222222222222",
  fullName: "Jane Doe",
  dateOfBirth: "1990-01-15",
  ageYears: 36,
  patientReference: "CNS-123",
  email: "jane@example.com",
};

const ALICE: DoctorPatientLookupRow = {
  id: "33333333-3333-4333-8333-333333333333",
  fullName: "Alice Smith",
  dateOfBirth: null,
  ageYears: null,
  patientReference: null,
  email: null,
};

function StatefulSelect(
  initial?: Partial<React.ComponentProps<typeof PatientSearchSelect>>,
) {
  const [value, setValue] = React.useState(initial?.value ?? "");
  const [selectedPatient, setSelectedPatient] = React.useState(
    initial?.selectedPatient ?? null,
  );
  return (
    <PatientSearchSelect
      value={value}
      selectedPatient={selectedPatient}
      onPatientIdChange={setValue}
      onSelectedPatientChange={setSelectedPatient}
      disabled={initial?.disabled}
      errorMessage={initial?.errorMessage}
    />
  );
}

function renderSelect(overrides?: Partial<React.ComponentProps<typeof PatientSearchSelect>>) {
  return render(<StatefulSelect {...overrides} />);
}

beforeEach(() => {
  mockSearch.mockReset();
  mockSearch.mockImplementation(async (term: string) => {
    const q = term.trim().toLowerCase();
    if (!q) return [ALICE, PATIENT];
    if (q.length >= 2 && "jane".includes(q)) return [PATIENT];
    if (q.length >= 2) return [];
    return [ALICE, PATIENT];
  });
});

describe("PatientSearchSelect", () => {
  it("renders patient search input (no raw UUID field)", () => {
    renderSelect();
    expect(screen.getByTestId("patient-search-input")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Patient ID/i)).toBeNull();
    expect(screen.queryByPlaceholderText(/UUID/i)).toBeNull();
  });

  it("loads default patients on focus without typing", async () => {
    renderSelect();
    fireEvent.focus(screen.getByTestId("patient-search-input"));
    await waitFor(() => {
      expect(mockSearch).toHaveBeenCalledWith("");
    });
    await waitFor(() => {
      expect(screen.getByTestId("patient-search-results")).toBeInTheDocument();
    });
    expect(screen.getByTestId(`patient-search-option-${PATIENT.id}`)).toBeInTheDocument();
    expect(screen.getByTestId(`patient-search-option-${ALICE.id}`)).toBeInTheDocument();
  });

  it("typing filters via backend when query is 2+ characters", async () => {
    renderSelect();
    fireEvent.focus(screen.getByTestId("patient-search-input"));
    await waitFor(() => expect(mockSearch).toHaveBeenCalledWith(""));

    fireEvent.change(screen.getByTestId("patient-search-input"), {
      target: { value: "Jane" },
    });
    await waitFor(() => {
      expect(mockSearch).toHaveBeenCalledWith("Jane");
    });
    await waitFor(() => {
      expect(screen.getByTestId(`patient-search-option-${PATIENT.id}`)).toBeInTheDocument();
    });
    expect(screen.queryByTestId(`patient-search-option-${ALICE.id}`)).toBeNull();
  });

  it("renders patient initials avatar in results and summary", async () => {
    renderSelect({
      value: PATIENT.id,
      selectedPatient: PATIENT,
    });
    expect(screen.getAllByTestId("patient-initials-avatar").length).toBeGreaterThan(0);
    expect(screen.getByTestId("selected-patient-name")).toHaveTextContent("Jane Doe");
    expect(screen.getByTestId("selected-patient-name").textContent).not.toContain(
      PATIENT.id,
    );
  });

  it("selecting a patient fills hidden patientId and shows summary card", async () => {
    renderSelect();
    fireEvent.focus(screen.getByTestId("patient-search-input"));
    await waitFor(() => expect(screen.getByTestId("patient-search-results")).toBeInTheDocument());

    fireEvent.click(screen.getByTestId(`patient-search-option-${PATIENT.id}`));

    await waitFor(() => {
      expect(screen.getByTestId("selected-patient-card")).toBeInTheDocument();
    });
    expect(screen.getByTestId("selected-patient-name")).toHaveTextContent("Jane Doe");
    const hidden = screen.getByTestId("patient-id-hidden") as HTMLInputElement;
    expect(hidden.value).toBe(PATIENT.id);
    expect(screen.queryByTestId("patient-search-input")).toBeNull();
  });

  it("clear/change removes selection", async () => {
    renderSelect({
      value: PATIENT.id,
      selectedPatient: PATIENT,
    });
    fireEvent.click(screen.getByTestId("clear-selected-patient"));
    await waitFor(() => {
      expect(screen.queryByTestId("selected-patient-card")).toBeNull();
      expect(screen.getByTestId("patient-search-input")).toBeInTheDocument();
    });
  });
});
