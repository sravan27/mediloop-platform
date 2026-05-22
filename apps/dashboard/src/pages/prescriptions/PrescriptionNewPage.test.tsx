/* @vitest-environment jsdom */
/**
 * Frontend PR 4 — page-level tests for /prescriptions/new.
 *
 * Behavioural coverage:
 *   1. Patient role is shown a "Not available" panel — no form.
 *   2. Doctor role can submit a valid draft and navigate to
 *      /prescriptions/:id/edit on success.
 *   3. Server-side `vet_requires_animal` from a bad submission lands
 *      under the animalId field — never as a raw error.
 *   4. The page never renders pharmacy / payment / delivery CTAs.
 */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockUseAuth = vi.fn();
vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

const mockCreatePrescriptionDraft = vi.fn();
vi.mock("@/components/prescriptions/PatientSearchSelect", () => ({
  PatientSearchSelect: ({
    onPatientIdChange,
    onSelectedPatientChange,
  }: {
    onPatientIdChange: (id: string) => void;
    onSelectedPatientChange: (p: { id: string; fullName: string } | null) => void;
  }) => (
    <div data-testid="patient-search-select-mock">
      <button
        type="button"
        data-testid="pick-patient-mock"
        onClick={() => {
          onPatientIdChange("pat-1");
          onSelectedPatientChange({ id: "pat-1", fullName: "Jane Doe" });
        }}
      >
        Select Jane Doe
      </button>
    </div>
  ),
}));

vi.mock("@/services/prescriptionsApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/prescriptionsApi")
  >("@/services/prescriptionsApi");
  return {
    ...actual,
    createPrescriptionDraft: (...args: unknown[]) =>
      mockCreatePrescriptionDraft(...args),
  };
});

import PrescriptionNewPage from "./PrescriptionNewPage";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/prescriptions/new"]}>
        <Routes>
          <Route path="/prescriptions/new" element={<PrescriptionNewPage />} />
          <Route
            path="/prescriptions/:id/edit"
            element={<div>edit page stub</div>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockUseAuth.mockReset();
  mockCreatePrescriptionDraft.mockReset();
});

describe("PrescriptionNewPage", () => {
  it("blocks patients with a 'Not available' panel", () => {
    mockUseAuth.mockReturnValue({ userRole: "patient", profile: {} });
    renderPage();
    expect(screen.getByText(/Not available/i)).toBeInTheDocument();
    expect(screen.queryByTestId("draft-prescription-form")).toBeNull();
  });

  it("renders the form for doctors and creates a draft on submit", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor", profile: {} });
    mockCreatePrescriptionDraft.mockResolvedValue({
      id: "rx-new",
      status: "draft",
    });
    renderPage();

    fireEvent.click(screen.getByLabelText(/Country/i));
    // The Radix Select renders options in a portal — pick by role.
    await waitFor(() => screen.getByRole("option", { name: "France" }));
    fireEvent.click(screen.getByRole("option", { name: "France" }));

    expect(screen.queryByLabelText(/Patient ID/i)).toBeNull();
    fireEvent.click(screen.getByTestId("pick-patient-mock"));
    fireEvent.click(screen.getByRole("button", { name: /Create draft/i }));

    await waitFor(() => {
      expect(mockCreatePrescriptionDraft).toHaveBeenCalledTimes(1);
    });
    expect(mockCreatePrescriptionDraft.mock.calls[0]![0]).toMatchObject({
      countryCode: "FR",
      patientId: "pat-1",
      animalId: null,
      prescriptionType: "normal",
      recurrenceType: "one_off",
    });

    // On success, we navigate to the edit page — the stub renders.
    await waitFor(() => {
      expect(screen.getByText("edit page stub")).toBeInTheDocument();
    });
  });

  it("vets see the animalId field and submit forwards it", async () => {
    mockUseAuth.mockReturnValue({ userRole: "veterinarian", profile: {} });
    mockCreatePrescriptionDraft.mockResolvedValue({
      id: "rx-vet",
      status: "draft",
    });
    renderPage();

    expect(screen.getByTestId("animal-id-field")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Country/i));
    await waitFor(() => screen.getByRole("option", { name: "France" }));
    fireEvent.click(screen.getByRole("option", { name: "France" }));
    fireEvent.click(screen.getByTestId("pick-patient-mock"));
    fireEvent.change(screen.getByLabelText(/Animal ID/i), {
      target: { value: "an-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create draft/i }));

    await waitFor(() => {
      expect(mockCreatePrescriptionDraft).toHaveBeenCalledTimes(1);
    });
    expect(mockCreatePrescriptionDraft.mock.calls[0]![0]).toMatchObject({
      animalId: "an-1",
    });
  });

  it("renders server-side vet_requires_animal under the animalId field", async () => {
    mockUseAuth.mockReturnValue({ userRole: "veterinarian", profile: {} });
    mockCreatePrescriptionDraft.mockRejectedValue(
      new PrescriptionsApiError(
        400,
        "vet_requires_animal",
        "Veterinary prescriptions require an animal.",
      ),
    );
    renderPage();

    fireEvent.click(screen.getByLabelText(/Country/i));
    await waitFor(() => screen.getByRole("option", { name: "France" }));
    fireEvent.click(screen.getByRole("option", { name: "France" }));
    fireEvent.click(screen.getByTestId("pick-patient-mock"));
    fireEvent.change(screen.getByLabelText(/Animal ID/i), {
      target: { value: "an-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create draft/i }));

    await waitFor(() => {
      const animalErr = document.querySelector("[data-error-field=animalId]");
      expect(animalErr?.textContent).toMatch(/animal/i);
    });
    // And it must NOT be shown in the page-level banner (it's field-scoped).
    expect(screen.queryByTestId("page-error")).toBeNull();
  });

  it("renders prescription_not_editable as a page-level banner, not raw", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor", profile: {} });
    mockCreatePrescriptionDraft.mockRejectedValue(
      new PrescriptionsApiError(
        409,
        "prescription_not_editable",
        "Prescription is in status 'signed' and cannot be edited.",
      ),
    );
    renderPage();

    fireEvent.click(screen.getByLabelText(/Country/i));
    await waitFor(() => screen.getByRole("option", { name: "France" }));
    fireEvent.click(screen.getByRole("option", { name: "France" }));
    fireEvent.click(screen.getByTestId("pick-patient-mock"));
    fireEvent.click(screen.getByRole("button", { name: /Create draft/i }));

    await waitFor(() => {
      expect(screen.getByTestId("page-error")).toBeInTheDocument();
    });
    expect(screen.getByTestId("page-error").textContent).toMatch(
      /past the draft stage/i,
    );
    // Raw backend message MUST NOT leak through.
    expect(screen.getByTestId("page-error").textContent).not.toMatch(
      /Prescription is in status/,
    );
  });

  it("does not render any pharmacy / payment / delivery actions", () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor", profile: {} });
    renderPage();
    const dom = document.body.textContent ?? "";
    expect(dom).not.toMatch(/route to pharmacy/i);
    expect(dom).not.toMatch(/assemble (basket|order)/i);
    expect(dom).not.toMatch(/seal package/i);
    expect(dom).not.toMatch(/pay (now|with stripe)/i);
    expect(dom).not.toMatch(/delivery scan/i);
    expect(dom).not.toMatch(/sign prescription/i);
    expect(dom).not.toMatch(/validate clinically/i);
  });
});
